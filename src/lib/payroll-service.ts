import { and, eq, gte, isNull, lte, asc } from 'drizzle-orm';
import {
  allowanceTypes,
  attendanceRecords,
  holidays,
  payrollAdjustments,
  userAllowances,
  users,
  wageHistory,
  type AppDb,
} from '@/db';
import { getScheduledWindow } from './attendance-engine';
import {
  calculateUserMonthlyPayroll,
  type MonthlyPayrollResult,
} from './payroll-engine';
import { extractAttendanceRules, getShopSettings } from './settings';
import { getMonthDateRange } from './time';
import { createNotification, notifyManagers, sendTelegramAlert } from './audit';

/**
 * Automatically scans open WORKING attendance records and flags MISSING_CHECKOUT
 * once `shiftEnd + missingCheckoutAfterMinutes` has passed.
 */
export async function syncMissingCheckouts(db: AppDb): Promise<number> {
  const settings = await getShopSettings(db);
  const openRecords = await db
    .select()
    .from(attendanceRecords)
    .where(and(eq(attendanceRecords.status, 'WORKING'), isNull(attendanceRecords.checkOutAt)));

  if (openRecords.length === 0) return 0;

  const now = new Date();
  let flaggedCount = 0;

  for (const rec of openRecords) {
    let shouldFlag = false;
    const window = getScheduledWindow(
      rec.workDate,
      rec.scheduledStart,
      rec.scheduledEnd,
      rec.isOvernight
    );

    if (window) {
      const baseEndMs = Math.max(
        window.endDt.getTime(),
        rec.checkInAt ? rec.checkInAt.getTime() : 0
      );
      const deadlineMs = baseEndMs + (settings.missingCheckoutAfterMinutes || 120) * 60000;
      if (now.getTime() > deadlineMs) shouldFlag = true;
    } else if (rec.checkInAt) {
      // Unscheduled shift open > 14 hours -> flag missing checkout
      if (now.getTime() - rec.checkInAt.getTime() > 14 * 60 * 60 * 1000) {
        shouldFlag = true;
      }
    }

    if (shouldFlag) {
      await db
        .update(attendanceRecords)
        .set({ status: 'MISSING_CHECKOUT', updatedAt: now })
        .where(eq(attendanceRecords.id, rec.id));
      flaggedCount += 1;

      const uRows = await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, rec.userId))
        .limit(1);
      const name = uRows[0]?.fullName || 'Nhân viên';

      await createNotification(db, {
        userId: rec.userId,
        title: 'Quên chấm công ra',
        message: `Ca ngày ${rec.workDate} chưa có giờ ra. Vui lòng gửi đơn giải trình để được tính công.`,
        link: '/staff/requests',
      });
      await notifyManagers(db, {
        title: 'Cảnh báo quên Check-out',
        message: `${name} quên chấm công ra ca ngày ${rec.workDate}.`,
        link: '/admin/attendance',
      });
      void sendTelegramAlert(
        settings.telegramBotToken,
        settings.telegramChatId,
        `⚠️ <b>Quên Check-out</b>: ${name} (ngày ${rec.workDate})`
      );
    }
  }

  return flaggedCount;
}

export interface ComputedStaffPayroll {
  user: typeof users.$inferSelect;
  result: MonthlyPayrollResult;
}

export async function computeLivePayrollForMonth(
  db: AppDb,
  month: string,
  targetUserId?: string
): Promise<ComputedStaffPayroll[]> {
  await syncMissingCheckouts(db);

  const settings = await getShopSettings(db);
  const rules = extractAttendanceRules(settings);
  const { startDate, endDate } = getMonthDateRange(month);

  const staffList = targetUserId
    ? await db.select().from(users).where(eq(users.id, targetUserId))
    : await db.select().from(users).orderBy(asc(users.employeeCode));

  const [allRecords, allWages, allHolidays, allUserAllowances, allAllowanceTypes, allAdjustments] =
    await Promise.all([
      db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            gte(attendanceRecords.workDate, startDate),
            lte(attendanceRecords.workDate, endDate),
            ...(targetUserId ? [eq(attendanceRecords.userId, targetUserId)] : [])
          )
        )
        .orderBy(asc(attendanceRecords.workDate), asc(attendanceRecords.checkInAt)),
      db.select().from(wageHistory),
      db
        .select()
        .from(holidays)
        .where(and(gte(holidays.date, startDate), lte(holidays.date, endDate))),
      db.select().from(userAllowances).where(eq(userAllowances.isActive, true)),
      db.select().from(allowanceTypes).where(eq(allowanceTypes.isActive, true)),
      db
        .select()
        .from(payrollAdjustments)
        .where(
          and(
            eq(payrollAdjustments.month, month),
            ...(targetUserId ? [eq(payrollAdjustments.userId, targetUserId)] : [])
          )
        ),
    ]);

  const allowanceTypeMap = new Map(allAllowanceTypes.map((t) => [t.id, t]));

  return staffList
    .filter((u) => targetUserId || u.role !== 'ADMIN' || u.hourlyRate > 0)
    .map((u) => {
      const userRecs = allRecords.filter((r) => r.userId === u.id);
      const userWages = allWages
        .filter((w) => w.userId === u.id)
        .map((w) => ({ hourlyRate: w.hourlyRate, effectiveFrom: w.effectiveFrom }));

      const userAllows = allUserAllowances
        .filter((ua) => ua.userId === u.id)
        .map((ua) => {
          const t = allowanceTypeMap.get(ua.allowanceTypeId);
          return t
            ? {
                name: t.name,
                calcType: t.calcType,
                amount: ua.amount,
                effectiveFrom: ua.effectiveFrom,
                effectiveTo: ua.effectiveTo,
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const userAdjs = allAdjustments
        .filter((a) => a.userId === u.id)
        .map((a) => ({
          id: a.id,
          type: a.type,
          amount: a.amount,
          occurredDate: a.occurredDate,
          note: a.note,
        }));

      const result = calculateUserMonthlyPayroll({
        month,
        defaultHourlyRate: u.hourlyRate,
        wageHistory: userWages,
        records: userRecs,
        holidays: allHolidays.map((h) => ({
          date: h.date,
          name: h.name,
          multiplier: h.multiplier,
        })),
        allowances: userAllows,
        adjustments: userAdjs,
        rules,
      });

      return { user: u, result };
    });
}
