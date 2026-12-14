import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, payrollAdjustments, payrollPeriods, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { createNotification, logAudit } from '@/lib/audit';
import { formatVnDate, formatVnMonth, formatVnd } from '@/lib/time';

const createSchema = z.object({
  userId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  type: z.enum(['BONUS', 'TIP', 'DEDUCTION', 'ADVANCE']),
  amount: z.number().int().min(1000, 'Số tiền phải >= 1.000đ.'),
  occurredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().min(1, 'Vui lòng nhập ghi chú / lý do.'),
});

const TYPE_VI: Record<string, string> = {
  BONUS: 'Thưởng',
  TIP: 'Chia tip',
  DEDUCTION: 'Khấu trừ',
  ADVANCE: 'Tạm ứng lương',
};

export async function GET(req: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month') || formatVnMonth();
    const db = await getDb();

    const [allUsers, rows] = await Promise.all([
      db.select({ id: users.id, fullName: users.fullName, employeeCode: users.employeeCode }).from(users),
      db
        .select()
        .from(payrollAdjustments)
        .where(eq(payrollAdjustments.month, month))
        .orderBy(desc(payrollAdjustments.occurredDate), desc(payrollAdjustments.createdAt)),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const filtered = actor.role === 'STAFF' ? rows.filter((r) => r.userId === actor.id) : rows;

    return NextResponse.json({
      adjustments: filtered.map((r) => ({
        ...r,
        user: userMap.get(r.userId) || null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const body = createSchema.parse(await req.json());
    const db = await getDb();

    const periodRows = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.month, body.month))
      .limit(1);

    if (periodRows[0] && (periodRows[0].status === 'APPROVED' || periodRows[0].status === 'PAID')) {
      return NextResponse.json(
        { error: `Kỳ lương tháng ${body.month} đã chốt, không thể thêm khoản điều chỉnh.` },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    await db.insert(payrollAdjustments).values({
      id,
      userId: body.userId,
      month: body.month,
      type: body.type,
      amount: body.amount,
      occurredDate: body.occurredDate || formatVnDate(),
      note: body.note.trim(),
      createdBy: actor.id,
    });

    const label = TYPE_VI[body.type] || body.type;
    await createNotification(db, {
      userId: body.userId,
      title: `Ghi nhận ${label.toLowerCase()}`,
      message: `${label} ${formatVnd(body.amount)} cho kỳ ${body.month}: ${body.note}`,
      link: '/staff/payroll',
    });

    await logAudit(db, {
      actor,
      action: 'CREATE_PAYROLL_ADJUSTMENT',
      entityType: 'payroll_adjustments',
      entityId: id,
      summary: `Ghi nhận ${label} ${formatVnd(body.amount)} (${body.month}): ${body.note}`,
      newValue: body,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
