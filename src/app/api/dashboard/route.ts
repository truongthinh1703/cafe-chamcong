import { NextResponse } from 'next/server';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { attendanceRecords, getDb, requests, shiftAssignments, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { computeLivePayrollForMonth, syncMissingCheckouts } from '@/lib/payroll-service';
import { getShopSettings } from '@/lib/settings';
import { formatVnDate, formatVnMonth } from '@/lib/time';

export async function GET() {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const db = await getDb();
    await syncMissingCheckouts(db);

    const today = formatVnDate();
    const month = formatVnMonth();

    const [
      settings,
      allUsers,
      todayShifts,
      todayAttendances,
      workingNow,
      pendingReqs,
      missingCheckouts,
      recentSelfieRows,
      livePayroll,
    ] = await Promise.all([
      getShopSettings(db),
      db
        .select({
          id: users.id,
          fullName: users.fullName,
          employeeCode: users.employeeCode,
          position: users.position,
          role: users.role,
          isActive: users.isActive,
        })
        .from(users),
      db
        .select()
        .from(shiftAssignments)
        .where(and(eq(shiftAssignments.workDate, today), eq(shiftAssignments.isPublished, true))),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.workDate, today)),
      db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.status, 'WORKING'))
        .orderBy(desc(attendanceRecords.checkInAt)),
      db.select({ id: requests.id }).from(requests).where(eq(requests.status, 'PENDING')),
      db
        .select({ id: attendanceRecords.id })
        .from(attendanceRecords)
        .where(eq(attendanceRecords.status, 'MISSING_CHECKOUT')),
      db
        .select()
        .from(attendanceRecords)
        .where(isNotNull(attendanceRecords.checkInSelfieUrl))
        .orderBy(desc(attendanceRecords.checkInAt))
        .limit(8),
      computeLivePayrollForMonth(db, month),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const checkedInShiftIds = new Set(
      todayAttendances.map((a) => a.shiftAssignmentId).filter(Boolean)
    );
    const checkedInUserIds = new Set(todayAttendances.map((a) => a.userId));

    const notCheckedInYet = todayShifts
      .filter((s) => !checkedInShiftIds.has(s.id) && !checkedInUserIds.has(s.userId))
      .map((s) => ({
        ...s,
        user: userMap.get(s.userId) || null,
      }));

    const lateTodayCount = todayAttendances.filter(
      (a) => a.lateMinutes - a.excusedLateMinutes > settings.lateGraceMinutes
    ).length;

    const estimatedTotalNet = livePayroll.reduce((sum, x) => sum + x.result.netPay, 0);
    const estimatedTotalMinutes = livePayroll.reduce(
      (sum, x) => sum + x.result.totalWorkedMinutes,
      0
    );

    return NextResponse.json({
      today,
      month,
      role: actor.role,
      shopName: settings.shopName,
      stats: {
        activeStaffCount: allUsers.filter((u) => u.isActive && u.role !== 'ADMIN').length,
        todayShiftsCount: todayShifts.length,
        workingNowCount: workingNow.length,
        lateTodayCount,
        pendingRequestsCount: pendingReqs.length,
        missingCheckoutCount: missingCheckouts.length,
        estimatedTotalNet: actor.role === 'ADMIN' ? estimatedTotalNet : null,
        estimatedTotalMinutes,
      },
      workingNow: workingNow.map((w) => ({
        ...w,
        user: userMap.get(w.userId) || null,
      })),
      notCheckedInYet,
      recentSelfies: recentSelfieRows.map((r) => ({
        id: r.id,
        workDate: r.workDate,
        checkInAt: r.checkInAt,
        checkInSelfieUrl: r.checkInSelfieUrl,
        status: r.status,
        user: userMap.get(r.userId) || null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
