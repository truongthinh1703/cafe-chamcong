import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { attendanceRecords, getDb, shiftAssignments } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { computeLivePayrollForMonth, syncMissingCheckouts } from '@/lib/payroll-service';
import { getShopSettings } from '@/lib/settings';
import { formatVnDate, formatVnMonth } from '@/lib/time';

export async function GET() {
  try {
    const user = await requireAuth();
    const db = await getDb();
    await syncMissingCheckouts(db);

    const today = formatVnDate();
    const month = formatVnMonth();
    const settings = await getShopSettings(db);

    const [todayShifts, openRecords, recentRecords, livePayroll] = await Promise.all([
      db
        .select()
        .from(shiftAssignments)
        .where(
          and(
            eq(shiftAssignments.userId, user.id),
            eq(shiftAssignments.workDate, today),
            eq(shiftAssignments.isPublished, true)
          )
        ),
      db
        .select()
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.userId, user.id), eq(attendanceRecords.status, 'WORKING')))
        .orderBy(desc(attendanceRecords.checkInAt))
        .limit(1),
      db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.userId, user.id))
        .orderBy(desc(attendanceRecords.workDate), desc(attendanceRecords.checkInAt))
        .limit(10),
      computeLivePayrollForMonth(db, month, user.id),
    ]);

    const summary = livePayroll[0]?.result;

    return NextResponse.json({
      today,
      month,
      serverNowMs: Date.now(),
      requireSelfie: settings.requireSelfie,
      enableGpsCheck: settings.enableGpsCheck,
      todayShifts,
      activeRecord: openRecords[0] || null,
      recentRecords,
      monthEstimate: summary
        ? {
            totalShifts: summary.totalShifts,
            totalWorkedMinutes: summary.totalWorkedMinutes,
            netPay: summary.netPay,
            lateCount: summary.lateCount,
            onTimeRate: summary.onTimeRate,
            attendanceGrade: summary.attendanceGrade,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
