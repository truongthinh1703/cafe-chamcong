import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import * as XLSX from 'xlsx';
import { getDb, payrollItems, payrollPeriods, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { computeLivePayrollForMonth } from '@/lib/payroll-service';
import type { DailyPayrollDetail } from '@/lib/payroll-engine';
import { formatVnMonth } from '@/lib/time';

export async function GET(req: Request) {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month') || formatVnMonth();
    const db = await getDb();

    const [periodRows, allUsers] = await Promise.all([
      db.select().from(payrollPeriods).where(eq(payrollPeriods.month, month)).limit(1),
      db.select().from(users),
    ]);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const period = periodRows[0];

    const summaryRows: Array<Record<string, string | number>> = [];
    const detailRows: Array<Record<string, string | number>> = [];

    if (period && (period.status === 'APPROVED' || period.status === 'PAID')) {
      const saved = await db
        .select()
        .from(payrollItems)
        .where(eq(payrollItems.periodId, period.id));

      for (const it of saved) {
        const u = userMap.get(it.userId);
        summaryRows.push({
          'Mã NV': u?.employeeCode || '',
          'Họ và tên': u?.fullName || '',
          'Vị trí': u?.position || '',
          'Số ca': it.totalShifts,
          'Tổng giờ': Number((it.totalWorkedMinutes / 60).toFixed(2)),
          'Số lần đi muộn': it.lateCount,
          'Phút đi muộn': it.lateMinutes,
          'Vắng KP': it.absentCount,
          'Đúng giờ (%)': it.onTimeRate,
          'Xếp loại': it.attendanceGrade,
          'Lương giờ': it.basePay,
          'Phụ cấp Lễ/Tết': it.holidayBonusPay,
          'Phụ cấp': it.allowancePay,
          'Thưởng': it.bonusPay,
          'Tip': it.tipPay,
          'Phạt trễ/sớm': it.latePenalty,
          'Phạt vắng': it.absentPenalty,
          'Khấu trừ khác': it.otherDeduction,
          'Tạm ứng': it.advanceDeduction,
          'THỰC LĨNH (VNĐ)': it.netPay,
          'Ngân hàng': u?.bankName || '',
          'Số tài khoản': u?.bankAccountNumber || '',
          'Trạng thái TT': it.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán',
        });

        const snap = it.snapshotJson as { dailyDetails?: DailyPayrollDetail[] };
        for (const d of snap.dailyDetails || []) {
          detailRows.push({
            'Mã NV': u?.employeeCode || '',
            'Họ và tên': u?.fullName || '',
            'Ngày': d.workDate,
            'Trạng thái': d.status,
            'Phút công': d.workedMinutes,
            'Đơn giá giờ': d.hourlyRate,
            'Hệ số lễ': d.multiplier,
            'Lương ca': d.basePay + d.holidayBonusPay,
            'Phạt ca': d.penalty,
          });
        }
      }
    } else {
      const computed = await computeLivePayrollForMonth(db, month);
      for (const { user: u, result } of computed) {
        summaryRows.push({
          'Mã NV': u.employeeCode,
          'Họ và tên': u.fullName,
          'Vị trí': u.position,
          'Số ca': result.totalShifts,
          'Tổng giờ': Number((result.totalWorkedMinutes / 60).toFixed(2)),
          'Số lần đi muộn': result.lateCount,
          'Phút đi muộn': result.lateMinutes,
          'Vắng KP': result.absentCount,
          'Đúng giờ (%)': result.onTimeRate,
          'Xếp loại': result.attendanceGrade,
          'Lương giờ': result.basePay,
          'Phụ cấp Lễ/Tết': result.holidayBonusPay,
          'Phụ cấp': result.allowancePay,
          'Thưởng': result.bonusPay,
          'Tip': result.tipPay,
          'Phạt trễ/sớm': result.latePenalty,
          'Phạt vắng': result.absentPenalty,
          'Khấu trừ khác': result.otherDeduction,
          'Tạm ứng': result.advanceDeduction,
          'THỰC LĨNH (VNĐ)': result.netPay,
          'Ngân hàng': u.bankName || '',
          'Số tài khoản': u.bankAccountNumber || '',
          'Trạng thái TT': 'Tạm tính',
        });

        for (const d of result.snapshot.dailyDetails) {
          detailRows.push({
            'Mã NV': u.employeeCode,
            'Họ và tên': u.fullName,
            'Ngày': d.workDate,
            'Trạng thái': d.status,
            'Phút công': d.workedMinutes,
            'Đơn giá giờ': d.hourlyRate,
            'Hệ số lễ': d.multiplier,
            'Lương ca': d.basePay + d.holidayBonusPay,
            'Phạt ca': d.penalty,
          });
        }
      }
    }

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(summaryRows);
    const ws2 = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(wb, ws1, 'Bang_Luong_Tong_Hop');
    XLSX.utils.book_append_sheet(wb, ws2, 'Chi_Tiet_Cong_Ngay');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="BangLuong_${month}.xlsx"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
