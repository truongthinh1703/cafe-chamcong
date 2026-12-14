import { parseVnDateTime } from './time';

export interface AttendanceRules {
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  roundingMinutes: number;
  penaltyMode: 'TIERED' | 'PER_MINUTE' | string;
  penaltyPerMinute: number;
  penaltyTier1MaxMinutes: number;
  penaltyTier1Amount: number;
  penaltyTier2Amount: number;
  absentPenaltyAmount: number;
  missingCheckoutAfterMinutes: number;
}

export interface AttendanceEvaluation {
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workedMinutes: number;
  status:
    | 'WORKING'
    | 'ON_TIME'
    | 'LATE'
    | 'EARLY_LEAVE'
    | 'LATE_AND_EARLY'
    | 'MISSING_CHECKOUT'
    | 'ABSENT'
    | 'LEAVE_APPROVED';
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function getScheduledWindow(
  workDate: string,
  scheduledStart: string | null | undefined,
  scheduledEnd: string | null | undefined,
  isOvernight = false
): { startDt: Date; endDt: Date } | null {
  if (!scheduledStart || !scheduledEnd) return null;
  const startDt = parseVnDateTime(workDate, scheduledStart, 0);
  const [sh, sm] = scheduledStart.split(':').map(Number);
  const [eh, em] = scheduledEnd.split(':').map(Number);
  const crossesMidnight = isOvernight || eh * 60 + em <= sh * 60 + sm;
  const endDt = parseVnDateTime(workDate, scheduledEnd, crossesMidnight ? 1 : 0);
  return { startDt, endDt };
}

/**
 * Pure attendance evaluator:
 * - Arriving early than shift start does NOT inflate payable time.
 * - Leaving later than shift end does NOT auto-add overtime.
 * - Supports overnight shifts cleanly in UTC+7.
 * - Applies rounding block (floor) cleanly.
 */
export function evaluateAttendance(params: {
  workDate: string;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  isOvernight?: boolean;
  checkInAt?: Date | null;
  checkOutAt?: Date | null;
  excusedLateMinutes?: number;
  excusedEarlyMinutes?: number;
  rules: Pick<
    AttendanceRules,
    'lateGraceMinutes' | 'earlyLeaveGraceMinutes' | 'roundingMinutes' | 'missingCheckoutAfterMinutes'
  >;
  now?: Date;
}): AttendanceEvaluation {
  const {
    workDate,
    scheduledStart,
    scheduledEnd,
    isOvernight = false,
    checkInAt,
    checkOutAt,
    excusedLateMinutes = 0,
    excusedEarlyMinutes = 0,
    rules,
    now = new Date(),
  } = params;

  if (!checkInAt) {
    return { lateMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: 0, status: 'ABSENT' };
  }

  const window = getScheduledWindow(workDate, scheduledStart, scheduledEnd, isOvernight);
  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;

  if (window) {
    const rawLate = Math.floor((checkInAt.getTime() - window.startDt.getTime()) / 60000);
    lateMinutes = Math.max(0, rawLate);
  }

  if (!checkOutAt) {
    if (window) {
      const baseEndMs = Math.max(window.endDt.getTime(), checkInAt.getTime());
      const deadlineMs = baseEndMs + (rules.missingCheckoutAfterMinutes || 120) * 60000;
      if (now.getTime() > deadlineMs) {
        return {
          lateMinutes,
          earlyLeaveMinutes: 0,
          workedMinutes: 0,
          status: 'MISSING_CHECKOUT',
        };
      }
    }
    return {
      lateMinutes,
      earlyLeaveMinutes: 0,
      workedMinutes: 0,
      status: 'WORKING',
    };
  }

  if (window) {
    const rawEarly = Math.floor((window.endDt.getTime() - checkOutAt.getTime()) / 60000);
    earlyLeaveMinutes = Math.max(0, rawEarly);
  }

  // Effective payable window: clamped to scheduled shift boundaries when scheduled
  let effectiveStartMs = checkInAt.getTime();
  let effectiveEndMs = checkOutAt.getTime();
  if (window) {
    effectiveStartMs = Math.max(effectiveStartMs, window.startDt.getTime());
    effectiveEndMs = Math.min(effectiveEndMs, window.endDt.getTime());
  }

  const rawWorked = Math.max(0, Math.floor((effectiveEndMs - effectiveStartMs) / 60000));
  const block = Math.max(1, rules.roundingMinutes || 1);
  const workedMinutes = Math.floor(rawWorked / block) * block;

  const billableLate = Math.max(0, lateMinutes - excusedLateMinutes);
  const billableEarly = Math.max(0, earlyLeaveMinutes - excusedEarlyMinutes);
  const isLate = billableLate > (rules.lateGraceMinutes || 0);
  const isEarly = billableEarly > (rules.earlyLeaveGraceMinutes || 0);

  let status: AttendanceEvaluation['status'] = 'ON_TIME';
  if (isLate && isEarly) status = 'LATE_AND_EARLY';
  else if (isLate) status = 'LATE';
  else if (isEarly) status = 'EARLY_LEAVE';

  return {
    lateMinutes,
    earlyLeaveMinutes,
    workedMinutes,
    status,
  };
}

export function calculateSingleViolationPenalty(
  violationMinutes: number,
  graceMinutes: number,
  rules: Pick<
    AttendanceRules,
    'penaltyMode' | 'penaltyPerMinute' | 'penaltyTier1MaxMinutes' | 'penaltyTier1Amount' | 'penaltyTier2Amount'
  >
): number {
  if (violationMinutes <= graceMinutes) return 0;

  if (rules.penaltyMode === 'PER_MINUTE') {
    const chargeable = violationMinutes - graceMinutes;
    return Math.round(chargeable * (rules.penaltyPerMinute || 0));
  }

  // TIERED mode
  if (violationMinutes <= (rules.penaltyTier1MaxMinutes || 15)) {
    return rules.penaltyTier1Amount || 0;
  }
  return rules.penaltyTier2Amount || 0;
}

export function calculateShiftPenalty(
  rawLateMinutes: number,
  excusedLateMinutes: number,
  rawEarlyMinutes: number,
  excusedEarlyMinutes: number,
  rules: AttendanceRules
): { latePenalty: number; earlyPenalty: number; totalPenalty: number; billableLate: number; billableEarly: number } {
  const billableLate = Math.max(0, rawLateMinutes - excusedLateMinutes);
  const billableEarly = Math.max(0, rawEarlyMinutes - excusedEarlyMinutes);

  const latePenalty = calculateSingleViolationPenalty(
    billableLate,
    rules.lateGraceMinutes || 0,
    rules
  );
  const earlyPenalty = calculateSingleViolationPenalty(
    billableEarly,
    rules.earlyLeaveGraceMinutes || 0,
    rules
  );

  return {
    latePenalty,
    earlyPenalty,
    totalPenalty: latePenalty + earlyPenalty,
    billableLate,
    billableEarly,
  };
}
