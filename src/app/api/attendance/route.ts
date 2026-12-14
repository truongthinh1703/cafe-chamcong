import { NextResponse } from 'next/server';
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import { attendanceRecords, getDb, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { computeLivePayrollForMonth, syncMissingCheckouts } from '@/lib/payroll-service';
import { formatVnMonth, getMonthDateRange } from '@/lib/time';

export async function GET(req: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month') || formatVnMonth();
    const date = searchParams.get('date');
    const status = searchParams.get('status');
    const userIdParam = searchParams.get('userId');
    const includeSummary = searchParams.get('summary') === 'true';

    const db = await getDb();
    await syncMissingCheckouts(db);

    const { startDate, endDate } = getMonthDateRange(month);
    const conditions = [];

    if (date) {
      conditions.push(eq(attendanceRecords.workDate, date));
    } else {
      conditions.push(
        gte(attendanceRecords.workDate, startDate),
        lte(attendanceRecords.workDate, endDate)
      );
    }

    if (actor.role === 'STAFF') {
      conditions.push(eq(attendanceRecords.userId, actor.id));
    } else if (userIdParam) {
      conditions.push(eq(attendanceRecords.userId, userIdParam));
    }

    if (status && status !== 'ALL') {
      conditions.push(eq(attendanceRecords.status, status));
    }

    const rows = await db
      .select({
        record: attendanceRecords,
        user: {
          id: users.id,
          employeeCode: users.employeeCode,
          fullName: users.fullName,
          position: users.position,
        },
      })
      .from(attendanceRecords)
      .innerJoin(users, eq(attendanceRecords.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(attendanceRecords.workDate), desc(attendanceRecords.checkInAt));

    let monthlySummary = null;
    if (includeSummary && actor.role !== 'STAFF') {
      const computed = await computeLivePayrollForMonth(db, month);
      monthlySummary = computed.map((c) => ({
        userId: c.user.id,
        employeeCode: c.user.employeeCode,
        fullName: c.user.fullName,
        position: c.user.position,
        totalShifts: c.result.totalShifts,
        totalWorkedMinutes: c.result.totalWorkedMinutes,
        lateCount: c.result.lateCount,
        lateMinutes: c.result.lateMinutes,
        earlyLeaveCount: c.result.earlyLeaveCount,
        absentCount: c.result.absentCount,
        missingCheckoutCount: c.result.missingCheckoutCount,
        onTimeRate: c.result.onTimeRate,
        attendanceGrade: c.result.attendanceGrade,
      }));
    }

    return NextResponse.json({
      month,
      records: rows.map((r) => ({ ...r.record, user: r.user })),
      monthlySummary,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
