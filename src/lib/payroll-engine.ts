import { calculateShiftPenalty, type AttendanceRules } from './attendance-engine';
import { getMonthDateRange } from './time';

export interface WageEntry {
  hourlyRate: number;
  effectiveFrom: string; // YYYY-MM-DD
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
  multiplier: number;
}

export interface AllowanceEntry {
  name: string;
  calcType: 'PER_SHIFT' | 'FIXED_MONTHLY' | string;
  amount: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface AdjustmentEntry {
  id: string;
  type: 'BONUS' | 'TIP' | 'DEDUCTION' | 'ADVANCE' | string;
  amount: number;
  occurredDate: string;
  note: string;
}

export interface AttendanceForPayroll {
  id: string;
  workDate: string;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  checkInAt?: Date | string | null;
  checkOutAt?: Date | string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  excusedLateMinutes: number;
  excusedEarlyMinutes: number;
  workedMinutes: number;
  status: string;
}

export interface DailyPayrollDetail {
  attendanceId: string;
  workDate: string;
  status: string;
  workedMinutes: number;
  hourlyRate: number;
  holidayName: string | null;
  multiplier: number;
  basePay: number;
  holidayBonusPay: number;
  billableLateMinutes: number;
  billableEarlyMinutes: number;
  penalty: number;
}

export interface MonthlyPayrollResult {
  totalShifts: number;
  totalWorkedMinutes: number;
  lateCount: number;
  lateMinutes: number;
  earlyLeaveCount: number;
  earlyLeaveMinutes: number;
  absentCount: number;
  missingCheckoutCount: number;
  onTimeRate: number;
  attendanceGrade: 'XUAT_SAC' | 'TOT' | 'TRUNG_BINH' | 'YEU';
  basePay: number;
  holidayBonusPay: number;
  allowancePay: number;
  bonusPay: number;
  tipPay: number;
  latePenalty: number;
  absentPenalty: number;
  otherDeduction: number;
  advanceDeduction: number;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  snapshot: {
    month: string;
    dailyDetails: DailyPayrollDetail[];
    allowances: Array<{ name: string; calcType: string; unitAmount: number; totalAmount: number }>;
    adjustments: AdjustmentEntry[];
    rulesUsed: AttendanceRules;
  };
}

/**
 * Resolves the active hourly rate on `workDate` from wage history.
 * Ensures a mid-month raise does NOT retroactively alter earlier shifts.
 */
export function resolveHourlyRateForDate(
  defaultRate: number,
  wageHistory: WageEntry[],
  workDate: string
): number {
  if (!wageHistory || wageHistory.length === 0) return defaultRate;
  const sorted = [...wageHistory].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let matched: number | null = null;
  for (const w of sorted) {
    if (w.effectiveFrom <= workDate) {
      matched = w.hourlyRate;
    } else {
      break;
    }
  }
  return matched ?? defaultRate;
}

export function calculateAttendanceGrade(
  onTimeRate: number,
  absentCount: number
): 'XUAT_SAC' | 'TOT' | 'TRUNG_BINH' | 'YEU' {
  if (absentCount === 0 && onTimeRate >= 95) return 'XUAT_SAC';
  if (absentCount <= 1 && onTimeRate >= 85) return 'TOT';
  if (onTimeRate >= 70) return 'TRUNG_BINH';
  return 'YEU';
}

export function calculateUserMonthlyPayroll(params: {
  month: string; // YYYY-MM
  defaultHourlyRate: number;
  wageHistory: WageEntry[];
  records: AttendanceForPayroll[];
  holidays: HolidayEntry[];
  allowances: AllowanceEntry[];
  adjustments: AdjustmentEntry[];
  rules: AttendanceRules;
}): MonthlyPayrollResult {
  const { month, defaultHourlyRate, wageHistory, records, holidays, allowances, adjustments, rules } =
    params;

  const holidayMap = new Map<string, HolidayEntry>();
  for (const h of holidays) {
    holidayMap.set(h.date, h);
  }

  let totalShifts = 0;
  let totalWorkedMinutes = 0;
  let lateCount = 0;
  let lateMinutes = 0;
  let earlyLeaveCount = 0;
  let earlyLeaveMinutes = 0;
  let absentCount = 0;
  let missingCheckoutCount = 0;
  let onTimeShifts = 0;

  let basePay = 0;
  let holidayBonusPay = 0;
  let latePenalty = 0;
  let absentPenalty = 0;

  const dailyDetails: DailyPayrollDetail[] = [];

  for (const rec of records) {
    if (rec.status === 'LEAVE_APPROVED') {
      dailyDetails.push({
        attendanceId: rec.id,
        workDate: rec.workDate,
        status: rec.status,
        workedMinutes: 0,
        hourlyRate: 0,
        holidayName: null,
        multiplier: 1,
        basePay: 0,
        holidayBonusPay: 0,
        billableLateMinutes: 0,
        billableEarlyMinutes: 0,
        penalty: 0,
      });
      continue;
    }

    if (rec.status === 'ABSENT') {
      absentCount += 1;
      const pen = rules.absentPenaltyAmount || 0;
      absentPenalty += pen;
      dailyDetails.push({
        attendanceId: rec.id,
        workDate: rec.workDate,
        status: rec.status,
        workedMinutes: 0,
        hourlyRate: 0,
        holidayName: null,
        multiplier: 1,
        basePay: 0,
        holidayBonusPay: 0,
        billableLateMinutes: 0,
        billableEarlyMinutes: 0,
        penalty: pen,
      });
      continue;
    }

    if (rec.status === 'MISSING_CHECKOUT') {
      missingCheckoutCount += 1;
      dailyDetails.push({
        attendanceId: rec.id,
        workDate: rec.workDate,
        status: rec.status,
        workedMinutes: 0,
        hourlyRate: resolveHourlyRateForDate(defaultHourlyRate, wageHistory, rec.workDate),
        holidayName: holidayMap.get(rec.workDate)?.name ?? null,
        multiplier: holidayMap.get(rec.workDate)?.multiplier ?? 1,
        basePay: 0,
        holidayBonusPay: 0,
        billableLateMinutes: Math.max(0, rec.lateMinutes - rec.excusedLateMinutes),
        billableEarlyMinutes: 0,
        penalty: 0,
      });
      continue;
    }

    // Completed shift (or WORKING with 0 workedMinutes so far)
    if (rec.status === 'WORKING') continue;

    totalShifts += 1;
    totalWorkedMinutes += rec.workedMinutes;

    const rate = resolveHourlyRateForDate(defaultHourlyRate, wageHistory, rec.workDate);
    const holiday = holidayMap.get(rec.workDate);
    const multiplier = holiday ? Math.max(1, holiday.multiplier) : 1;

    const shiftBase = Math.round((rec.workedMinutes / 60) * rate);
    const shiftHolidayExtra = Math.round((rec.workedMinutes / 60) * rate * (multiplier - 1));

    basePay += shiftBase;
    holidayBonusPay += shiftHolidayExtra;

    const pen = calculateShiftPenalty(
      rec.lateMinutes,
      rec.excusedLateMinutes,
      rec.earlyLeaveMinutes,
      rec.excusedEarlyMinutes,
      rules
    );

    const countedLate = pen.billableLate > (rules.lateGraceMinutes || 0);
    const countedEarly = pen.billableEarly > (rules.earlyLeaveGraceMinutes || 0);

    if (countedLate) {
      lateCount += 1;
      lateMinutes += pen.billableLate;
    }
    if (countedEarly) {
      earlyLeaveCount += 1;
      earlyLeaveMinutes += pen.billableEarly;
    }
    if (!countedLate && !countedEarly) {
      onTimeShifts += 1;
    }

    latePenalty += pen.totalPenalty;

    dailyDetails.push({
      attendanceId: rec.id,
      workDate: rec.workDate,
      status: rec.status,
      workedMinutes: rec.workedMinutes,
      hourlyRate: rate,
      holidayName: holiday?.name ?? null,
      multiplier,
      basePay: shiftBase,
      holidayBonusPay: shiftHolidayExtra,
      billableLateMinutes: pen.billableLate,
      billableEarlyMinutes: pen.billableEarly,
      penalty: pen.totalPenalty,
    });
  }

  // Allowances overlapping this month
  const { startDate, endDate } = getMonthDateRange(month);
  let allowancePay = 0;
  const allowanceBreakdown: Array<{
    name: string;
    calcType: string;
    unitAmount: number;
    totalAmount: number;
  }> = [];

  for (const a of allowances) {
    const overlapsMonth =
      a.effectiveFrom <= endDate && (!a.effectiveTo || a.effectiveTo >= startDate);
    if (!overlapsMonth) continue;

    let amount = 0;
    if (a.calcType === 'PER_SHIFT') {
      amount = a.amount * totalShifts;
    } else {
      amount = totalShifts > 0 ? a.amount : 0;
    }
    allowancePay += amount;
    allowanceBreakdown.push({
      name: a.name,
      calcType: a.calcType,
      unitAmount: a.amount,
      totalAmount: amount,
    });
  }

  // Adjustments (bonus, tip, other deduction, salary advance)
  let bonusPay = 0;
  let tipPay = 0;
  let otherDeduction = 0;
  let advanceDeduction = 0;

  for (const adj of adjustments) {
    const amt = Math.max(0, Math.round(adj.amount));
    if (adj.type === 'BONUS') bonusPay += amt;
    else if (adj.type === 'TIP') tipPay += amt;
    else if (adj.type === 'DEDUCTION') otherDeduction += amt;
    else if (adj.type === 'ADVANCE') advanceDeduction += amt;
  }

  const evaluatedDenominator = totalShifts + absentCount;
  const onTimeRate =
    evaluatedDenominator > 0 ? Math.round((onTimeShifts / evaluatedDenominator) * 1000) / 10 : 100;
  const attendanceGrade = calculateAttendanceGrade(onTimeRate, absentCount);

  const grossPay = basePay + holidayBonusPay + allowancePay + bonusPay + tipPay;
  const totalDeductions = latePenalty + absentPenalty + otherDeduction + advanceDeduction;
  const netPay = Math.max(0, grossPay - totalDeductions);

  return {
    totalShifts,
    totalWorkedMinutes,
    lateCount,
    lateMinutes,
    earlyLeaveCount,
    earlyLeaveMinutes,
    absentCount,
    missingCheckoutCount,
    onTimeRate,
    attendanceGrade,
    basePay,
    holidayBonusPay,
    allowancePay,
    bonusPay,
    tipPay,
    latePenalty,
    absentPenalty,
    otherDeduction,
    advanceDeduction,
    grossPay,
    totalDeductions,
    netPay,
    snapshot: {
      month,
      dailyDetails,
      allowances: allowanceBreakdown,
      adjustments,
      rulesUsed: rules,
    },
  };
}
