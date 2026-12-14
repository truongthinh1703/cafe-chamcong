import { describe, expect, it } from 'vitest';
import { generateKioskToken, verifyKioskInput } from '@/lib/qr';
import {
  calculateDistanceMeters,
  calculateShiftPenalty,
  evaluateAttendance,
  type AttendanceRules,
} from '@/lib/attendance-engine';
import {
  calculateUserMonthlyPayroll,
  resolveHourlyRateForDate,
} from '@/lib/payroll-engine';
import { parseVnDateTime } from '@/lib/time';

const DEFAULT_RULES: AttendanceRules = {
  lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5,
  roundingMinutes: 1,
  penaltyMode: 'TIERED',
  penaltyPerMinute: 2000,
  penaltyTier1MaxMinutes: 15,
  penaltyTier1Amount: 20000,
  penaltyTier2Amount: 50000,
  absentPenaltyAmount: 100000,
  missingCheckoutAfterMinutes: 120,
};

describe('Dynamic Kiosk QR & 6-digit TOTP', () => {
  const secret = 'test-cafe-secret-123456';

  it('verifies valid QR token and 6-digit code in current and adjacent buckets', () => {
    const t0 = 1_760_000_010_000;
    const payload = generateKioskToken(secret, t0, 30);

    expect(payload.token.startsWith('CAFEQR.v1.')).toBe(true);
    expect(payload.code6).toMatch(/^\d{6}$/);

    // Same bucket
    expect(verifyKioskInput(secret, payload.token, t0 + 5_000, 30, 1).valid).toBe(true);
    expect(verifyKioskInput(secret, payload.code6, t0 + 5_000, 30, 1).valid).toBe(true);

    // Next bucket (+30s) still accepted within window=1
    expect(verifyKioskInput(secret, payload.token, t0 + 30_000, 30, 1).valid).toBe(true);
    expect(verifyKioskInput(secret, payload.code6, t0 + 30_000, 30, 1).valid).toBe(true);
  });

  it('rejects expired tokens (>60s old) and tampered signatures', () => {
    const t0 = 1_760_000_010_000;
    const payload = generateKioskToken(secret, t0, 30);

    // Expired (+75s -> 2+ buckets later)
    expect(verifyKioskInput(secret, payload.token, t0 + 75_000, 30, 1).valid).toBe(false);
    expect(verifyKioskInput(secret, payload.code6, t0 + 75_000, 30, 1).valid).toBe(false);

    // Tampered signature
    expect(verifyKioskInput(secret, `${payload.token}dead`, t0, 30, 1).valid).toBe(false);
    // Wrong secret
    expect(verifyKioskInput('wrong-secret', payload.token, t0, 30, 1).valid).toBe(false);
  });
});

describe('Attendance Engine', () => {
  it('clamps early arrival and late stay to scheduled shift boundaries', () => {
    // Shift 07:00 - 12:00 (300 mins). Staff arrives 06:40 and leaves 12:25 -> still 300 mins!
    const res = evaluateAttendance({
      workDate: '2026-12-10',
      scheduledStart: '07:00',
      scheduledEnd: '12:00',
      checkInAt: parseVnDateTime('2026-12-10', '06:40'),
      checkOutAt: parseVnDateTime('2026-12-10', '12:25'),
      rules: DEFAULT_RULES,
    });
    expect(res.lateMinutes).toBe(0);
    expect(res.earlyLeaveMinutes).toBe(0);
    expect(res.workedMinutes).toBe(300);
    expect(res.status).toBe('ON_TIME');
  });

  it('handles overnight shift cleanly across midnight in UTC+7', () => {
    // Shift 18:00 -> 01:00 next day (420 mins)
    const res = evaluateAttendance({
      workDate: '2026-12-10',
      scheduledStart: '18:00',
      scheduledEnd: '01:00',
      isOvernight: true,
      checkInAt: parseVnDateTime('2026-12-10', '18:00'),
      checkOutAt: parseVnDateTime('2026-12-10', '01:00', 1),
      rules: DEFAULT_RULES,
    });
    expect(res.workedMinutes).toBe(420);
    expect(res.status).toBe('ON_TIME');
  });

  it('applies excused late minutes from approved LATE_EARLY request', () => {
    // Arrived 18 mins late, approved 15 mins excuse -> billable = 3 mins (within 5m grace -> ON_TIME, 0 penalty!)
    const res = evaluateAttendance({
      workDate: '2026-12-10',
      scheduledStart: '07:00',
      scheduledEnd: '12:00',
      checkInAt: parseVnDateTime('2026-12-10', '07:18'),
      checkOutAt: parseVnDateTime('2026-12-10', '12:00'),
      excusedLateMinutes: 15,
      rules: DEFAULT_RULES,
    });
    expect(res.lateMinutes).toBe(18);
    expect(res.workedMinutes).toBe(282);
    expect(res.status).toBe('ON_TIME');

    const pen = calculateShiftPenalty(res.lateMinutes, 15, 0, 0, DEFAULT_RULES);
    expect(pen.totalPenalty).toBe(0);
  });

  it('computes TIERED vs PER_MINUTE penalties accurately', () => {
    // Tier 1 (6..15 min) -> 20,000đ
    expect(calculateShiftPenalty(12, 0, 0, 0, DEFAULT_RULES).totalPenalty).toBe(20000);
    // Tier 2 (>15 min) -> 50,000đ
    expect(calculateShiftPenalty(25, 0, 0, 0, DEFAULT_RULES).totalPenalty).toBe(50000);
    // Within 5 min grace -> 0đ
    expect(calculateShiftPenalty(5, 0, 0, 0, DEFAULT_RULES).totalPenalty).toBe(0);

    // PER_MINUTE mode: 12 mins late with 5 min grace = 7 chargeable * 2000 = 14,000đ
    const perMinRules: AttendanceRules = { ...DEFAULT_RULES, penaltyMode: 'PER_MINUTE' };
    expect(calculateShiftPenalty(12, 0, 0, 0, perMinRules).totalPenalty).toBe(14000);
  });

  it('flags MISSING_CHECKOUT after grace window past shift end, but never immediately on check-in', () => {
    const res = evaluateAttendance({
      workDate: '2026-12-10',
      scheduledStart: '07:00',
      scheduledEnd: '12:00',
      checkInAt: parseVnDateTime('2026-12-10', '07:02'),
      checkOutAt: null,
      rules: DEFAULT_RULES,
      now: parseVnDateTime('2026-12-10', '14:30'), // > 12:00 + 120 mins
    });
    expect(res.status).toBe('MISSING_CHECKOUT');

    // Fresh check-in at 16:30 even if bound to an earlier shift stays WORKING initially
    const fresh = evaluateAttendance({
      workDate: '2026-12-10',
      scheduledStart: '07:00',
      scheduledEnd: '12:00',
      checkInAt: parseVnDateTime('2026-12-10', '16:30'),
      checkOutAt: null,
      rules: DEFAULT_RULES,
      now: parseVnDateTime('2026-12-10', '16:31'),
    });
    expect(fresh.status).toBe('WORKING');
  });

  it('calculates Haversine GPS distance accurately', () => {
    const d = calculateDistanceMeters(10.776889, 106.700806, 10.776889, 106.701256);
    expect(d).toBeGreaterThan(40);
    expect(d).toBeLessThan(60);
  });
});

describe('Payroll Engine', () => {
  it('resolves mid-month wage raises without altering earlier shifts', () => {
    const history = [
      { hourlyRate: 25000, effectiveFrom: '2026-12-01' },
      { hourlyRate: 30000, effectiveFrom: '2026-12-15' },
    ];
    expect(resolveHourlyRateForDate(30000, history, '2026-12-10')).toBe(25000);
    expect(resolveHourlyRateForDate(30000, history, '2026-12-15')).toBe(30000);
    expect(resolveHourlyRateForDate(30000, history, '2026-12-20')).toBe(30000);
  });

  it('computes complete monthly part-time payroll with holiday x2, allowances, tips, penalties & advances', () => {
    const result = calculateUserMonthlyPayroll({
      month: '2026-12',
      defaultHourlyRate: 30000,
      wageHistory: [
        { hourlyRate: 25000, effectiveFrom: '2026-12-01' },
        { hourlyRate: 30000, effectiveFrom: '2026-12-15' },
      ],
      holidays: [{ date: '2026-12-24', name: 'Giáng sinh', multiplier: 2 }],
      allowances: [
        { name: 'Ăn ca', calcType: 'PER_SHIFT', amount: 20000, effectiveFrom: '2026-12-01' },
        { name: 'Gửi xe', calcType: 'FIXED_MONTHLY', amount: 150000, effectiveFrom: '2026-12-01' },
      ],
      adjustments: [
        { id: '1', type: 'BONUS', amount: 100000, occurredDate: '2026-12-12', note: 'Thưởng KPI' },
        { id: '2', type: 'TIP', amount: 50000, occurredDate: '2026-12-14', note: 'Chia tip tuần' },
        { id: '3', type: 'ADVANCE', amount: 200000, occurredDate: '2026-12-16', note: 'Ứng lương' },
        { id: '4', type: 'DEDUCTION', amount: 30000, occurredDate: '2026-12-18', note: 'Vỡ ly' },
      ],
      records: [
        // 10/12: 5h @ 25k = 125,000đ, on time
        {
          id: 'r1',
          workDate: '2026-12-10',
          lateMinutes: 3,
          earlyLeaveMinutes: 0,
          excusedLateMinutes: 0,
          excusedEarlyMinutes: 0,
          workedMinutes: 300,
          status: 'ON_TIME',
        },
        // 16/12: 5h @ 30k = 150,000đ, late 12m -> penalty 20,000đ
        {
          id: 'r2',
          workDate: '2026-12-16',
          lateMinutes: 12,
          earlyLeaveMinutes: 0,
          excusedLateMinutes: 0,
          excusedEarlyMinutes: 0,
          workedMinutes: 300,
          status: 'LATE',
        },
        // 24/12 (Holiday x2): 5h @ 30k = 150,000đ base + 150,000đ holiday bonus
        {
          id: 'r3',
          workDate: '2026-12-24',
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          excusedLateMinutes: 0,
          excusedEarlyMinutes: 0,
          workedMinutes: 300,
          status: 'ON_TIME',
        },
        // 25/12: Approved leave -> 0 pay, 0 penalty
        {
          id: 'r4',
          workDate: '2026-12-25',
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          excusedLateMinutes: 0,
          excusedEarlyMinutes: 0,
          workedMinutes: 0,
          status: 'LEAVE_APPROVED',
        },
      ],
      rules: DEFAULT_RULES,
    });

    expect(result.totalShifts).toBe(3);
    expect(result.totalWorkedMinutes).toBe(900);
    expect(result.basePay).toBe(125000 + 150000 + 150000); // 425,000
    expect(result.holidayBonusPay).toBe(150000);
    expect(result.allowancePay).toBe(20000 * 3 + 150000); // 210,000
    expect(result.bonusPay).toBe(100000);
    expect(result.tipPay).toBe(50000);
    expect(result.latePenalty).toBe(20000);
    expect(result.absentPenalty).toBe(0);
    expect(result.otherDeduction).toBe(30000);
    expect(result.advanceDeduction).toBe(200000);
    // Gross = 425k + 150k + 210k + 100k + 50k = 935,000
    // Deductions = 20k + 30k + 200k = 250,000
    // Net = 685,000
    expect(result.grossPay).toBe(935000);
    expect(result.totalDeductions).toBe(250000);
    expect(result.netPay).toBe(685000);
  });
});
