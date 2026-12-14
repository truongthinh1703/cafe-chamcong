import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, payrollItems, payrollPeriods, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { createNotification, logAudit } from '@/lib/audit';
import { buildVietQrUrl } from '@/lib/banks';
import { computeLivePayrollForMonth } from '@/lib/payroll-service';
import { getShopSettings } from '@/lib/settings';
import { formatVnMonth, formatVnd } from '@/lib/time';

const actionSchema = z.object({
  action: z.enum(['CALCULATE', 'APPROVE', 'REOPEN', 'MARK_PAID']),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  itemId: z.string().optional(),
  note: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month') || formatVnMonth();
    const db = await getDb();

    const [settings, periodRows, allUsers] = await Promise.all([
      getShopSettings(db),
      db.select().from(payrollPeriods).where(eq(payrollPeriods.month, month)).limit(1),
      db.select().from(users),
    ]);

    const period = periodRows[0] || null;
    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    // If period is APPROVED or PAID -> ALWAYS return immutable snapshot from payroll_items
    if (period && (period.status === 'APPROVED' || period.status === 'PAID')) {
      const savedItems = await db
        .select()
        .from(payrollItems)
        .where(eq(payrollItems.periodId, period.id));

      const filtered =
        actor.role === 'STAFF'
          ? savedItems.filter((it) => it.userId === actor.id)
          : savedItems;

      return NextResponse.json({
        month,
        shopName: settings.shopName,
        isLocked: true,
        period,
        items: filtered.map((it) => {
          const u = userMap.get(it.userId);
          return {
            ...it,
            user: u
              ? {
                  id: u.id,
                  employeeCode: u.employeeCode,
                  fullName: u.fullName,
                  position: u.position,
                  bankBin: u.bankBin,
                  bankName: u.bankName,
                  bankAccountNumber: u.bankAccountNumber,
                  bankAccountName: u.bankAccountName,
                }
              : null,
            vietQrUrl: buildVietQrUrl({
              bankBin: u?.bankBin,
              accountNumber: u?.bankAccountNumber,
              accountName: u?.bankAccountName || u?.fullName,
              amount: it.netPay,
              description: `Luong ${month} ${u?.employeeCode || ''}`,
            }),
          };
        }),
      });
    }

    // Live calculation for DRAFT / CALCULATED / uncreated period
    const computed = await computeLivePayrollForMonth(
      db,
      month,
      actor.role === 'STAFF' ? actor.id : undefined
    );

    const savedMap = new Map<string, typeof payrollItems.$inferSelect>();
    if (period) {
      const existingItems = await db
        .select()
        .from(payrollItems)
        .where(eq(payrollItems.periodId, period.id));
      for (const ex of existingItems) savedMap.set(ex.userId, ex);
    }

    const items = computed.map(({ user: u, result }) => {
      const saved = savedMap.get(u.id);
      return {
        id: saved?.id || `live-${u.id}`,
        periodId: period?.id || null,
        userId: u.id,
        month,
        totalShifts: result.totalShifts,
        totalWorkedMinutes: result.totalWorkedMinutes,
        lateCount: result.lateCount,
        lateMinutes: result.lateMinutes,
        earlyLeaveCount: result.earlyLeaveCount,
        earlyLeaveMinutes: result.earlyLeaveMinutes,
        absentCount: result.absentCount,
        missingCheckoutCount: result.missingCheckoutCount,
        onTimeRate: result.onTimeRate,
        attendanceGrade: result.attendanceGrade,
        basePay: result.basePay,
        holidayBonusPay: result.holidayBonusPay,
        allowancePay: result.allowancePay,
        bonusPay: result.bonusPay,
        tipPay: result.tipPay,
        latePenalty: result.latePenalty,
        absentPenalty: result.absentPenalty,
        otherDeduction: result.otherDeduction,
        advanceDeduction: result.advanceDeduction,
        netPay: result.netPay,
        paymentStatus: saved?.paymentStatus || 'UNPAID',
        paidAt: saved?.paidAt || null,
        snapshotJson: result.snapshot,
        user: {
          id: u.id,
          employeeCode: u.employeeCode,
          fullName: u.fullName,
          position: u.position,
          bankBin: u.bankBin,
          bankName: u.bankName,
          bankAccountNumber: u.bankAccountNumber,
          bankAccountName: u.bankAccountName,
        },
        vietQrUrl: buildVietQrUrl({
          bankBin: u.bankBin,
          accountNumber: u.bankAccountNumber,
          accountName: u.bankAccountName || u.fullName,
          amount: result.netPay,
          description: `Luong ${month} ${u.employeeCode}`,
        }),
      };
    });

    const totalGross = computed.reduce((s, x) => s + x.result.grossPay, 0);
    const totalDeductions = computed.reduce((s, x) => s + x.result.totalDeductions, 0);
    const totalNet = computed.reduce((s, x) => s + x.result.netPay, 0);

    return NextResponse.json({
      month,
      shopName: settings.shopName,
      isLocked: false,
      period: period || {
        id: null,
        month,
        status: 'DRAFT',
        totalGross,
        totalDeductions,
        totalNet,
      },
      items,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const body = actionSchema.parse(await req.json());
    const db = await getDb();
    const now = new Date();

    if (
      (body.action === 'APPROVE' || body.action === 'REOPEN' || body.action === 'MARK_PAID') &&
      actor.role !== 'ADMIN'
    ) {
      return NextResponse.json(
        { error: 'Chỉ Chủ quán (Admin) mới có quyền chốt, mở lại hoặc xác nhận chi trả lương.' },
        { status: 403 }
      );
    }

    const periodRows = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.month, body.month))
      .limit(1);
    let period = periodRows[0] || null;

    if (body.action === 'REOPEN') {
      if (!period || period.status !== 'APPROVED') {
        return NextResponse.json({ error: 'Chỉ có thể mở lại kỳ lương đang ở trạng thái Đã chốt.' }, { status: 400 });
      }
      await db
        .update(payrollPeriods)
        .set({ status: 'CALCULATED', updatedAt: now })
        .where(eq(payrollPeriods.id, period.id));
      await logAudit(db, {
        actor,
        action: 'REOPEN_PAYROLL',
        entityType: 'payroll_periods',
        entityId: period.id,
        summary: `Mở lại kỳ lương tháng ${body.month} để điều chỉnh`,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'MARK_PAID') {
      if (!body.itemId) {
        return NextResponse.json({ error: 'Thiếu itemId.' }, { status: 400 });
      }
      if (!period || (period.status !== 'APPROVED' && period.status !== 'PAID')) {
        return NextResponse.json(
          { error: 'Vui lòng bấm "Chốt kỳ lương" trước khi đánh dấu đã chuyển khoản.' },
          { status: 400 }
        );
      }

      const itemRows = await db
        .select()
        .from(payrollItems)
        .where(eq(payrollItems.id, body.itemId))
        .limit(1);
      const item = itemRows[0];
      if (!item) {
        return NextResponse.json({ error: 'Không tìm thấy dòng lương.' }, { status: 404 });
      }

      await db
        .update(payrollItems)
        .set({ paymentStatus: 'PAID', paidAt: now, updatedAt: now })
        .where(eq(payrollItems.id, item.id));

      const allItems = await db
        .select()
        .from(payrollItems)
        .where(eq(payrollItems.periodId, period.id));
      const allPaid = allItems.every((x) => x.id === item.id || x.paymentStatus === 'PAID');
      if (allPaid) {
        await db
          .update(payrollPeriods)
          .set({ status: 'PAID', updatedAt: now })
          .where(eq(payrollPeriods.id, period.id));
      }

      await createNotification(db, {
        userId: item.userId,
        title: `Đã thanh toán lương tháng ${body.month}`,
        message: `Chủ quán đã chuyển khoản lương thực lĩnh ${formatVnd(item.netPay)}.`,
        link: '/staff/payroll',
      });

      await logAudit(db, {
        actor,
        action: 'MARK_PAYROLL_ITEM_PAID',
        entityType: 'payroll_items',
        entityId: item.id,
        summary: `Xác nhận đã chuyển khoản ${formatVnd(item.netPay)} kỳ ${body.month}`,
      });

      return NextResponse.json({ ok: true, allPaid });
    }

    // CALCULATE or APPROVE
    if (period && (period.status === 'APPROVED' || period.status === 'PAID')) {
      return NextResponse.json(
        { error: `Kỳ lương tháng ${body.month} đã chốt. Muốn tính lại hãy mở lại kỳ lương trước.` },
        { status: 400 }
      );
    }

    const computed = await computeLivePayrollForMonth(db, body.month);
    const totalGross = computed.reduce((s, x) => s + x.result.grossPay, 0);
    const totalDeductions = computed.reduce((s, x) => s + x.result.totalDeductions, 0);
    const totalNet = computed.reduce((s, x) => s + x.result.netPay, 0);
    const nextStatus = body.action === 'APPROVE' ? 'APPROVED' : 'CALCULATED';

    if (!period) {
      const periodId = crypto.randomUUID();
      await db.insert(payrollPeriods).values({
        id: periodId,
        month: body.month,
        status: nextStatus,
        totalGross,
        totalDeductions,
        totalNet,
        approvedBy: body.action === 'APPROVE' ? actor.id : null,
        approvedAt: body.action === 'APPROVE' ? now : null,
        note: body.note || null,
      });
      const created = await db
        .select()
        .from(payrollPeriods)
        .where(eq(payrollPeriods.id, periodId))
        .limit(1);
      period = created[0];
    } else {
      await db
        .update(payrollPeriods)
        .set({
          status: nextStatus,
          totalGross,
          totalDeductions,
          totalNet,
          approvedBy: body.action === 'APPROVE' ? actor.id : period.approvedBy,
          approvedAt: body.action === 'APPROVE' ? now : period.approvedAt,
          note: body.note ?? period.note,
          updatedAt: now,
        })
        .where(eq(payrollPeriods.id, period.id));
    }

    // Replace items with fresh snapshot
    await db.delete(payrollItems).where(eq(payrollItems.periodId, period.id));
    for (const { user: u, result } of computed) {
      await db.insert(payrollItems).values({
        id: crypto.randomUUID(),
        periodId: period.id,
        userId: u.id,
        month: body.month,
        totalShifts: result.totalShifts,
        totalWorkedMinutes: result.totalWorkedMinutes,
        lateCount: result.lateCount,
        lateMinutes: result.lateMinutes,
        earlyLeaveCount: result.earlyLeaveCount,
        earlyLeaveMinutes: result.earlyLeaveMinutes,
        absentCount: result.absentCount,
        missingCheckoutCount: result.missingCheckoutCount,
        onTimeRate: result.onTimeRate,
        attendanceGrade: result.attendanceGrade,
        basePay: result.basePay,
        holidayBonusPay: result.holidayBonusPay,
        allowancePay: result.allowancePay,
        bonusPay: result.bonusPay,
        tipPay: result.tipPay,
        latePenalty: result.latePenalty,
        absentPenalty: result.absentPenalty,
        otherDeduction: result.otherDeduction,
        advanceDeduction: result.advanceDeduction,
        netPay: result.netPay,
        paymentStatus: 'UNPAID',
        snapshotJson: result.snapshot,
      });

      if (body.action === 'APPROVE') {
        await createNotification(db, {
          userId: u.id,
          title: `Phiếu lương tháng ${body.month} đã chốt`,
          message: `Tổng thực lĩnh: ${formatVnd(result.netPay)} (${result.totalShifts} ca). Chạm để xem chi tiết.`,
          link: '/staff/payroll',
        });
      }
    }

    await logAudit(db, {
      actor,
      action: body.action === 'APPROVE' ? 'APPROVE_PAYROLL' : 'CALCULATE_PAYROLL',
      entityType: 'payroll_periods',
      entityId: period.id,
      summary: `${body.action === 'APPROVE' ? 'Chốt' : 'Tính'} kỳ lương tháng ${body.month} (${
        computed.length
      } NV, tổng thực lĩnh ${formatVnd(totalNet)})`,
    });

    return NextResponse.json({ ok: true, status: nextStatus, totalNet });
  } catch (err) {
    return handleApiError(err);
  }
}
