import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import {
  allowanceTypes,
  attendanceRecords,
  getDb,
  holidays,
  payrollAdjustments,
  registrationWindows,
  requests,
  shiftAssignments,
  shiftTemplates,
  shopSettings,
  userAllowances,
  users,
  wageHistory,
} from './index';
import {
  addDaysToDateStr,
  formatVnDate,
  formatVnMonth,
  getWeekRange,
  parseVnDateTime,
} from '../lib/time';

async function runSeed() {
  console.log('🌱 Bắt đầu tạo dữ liệu mẫu quán cafe (CafeTime)...');
  const db = await getDb();

  const today = formatVnDate();
  const month = formatVnMonth();
  const { weekStart, weekEnd, days } = getWeekRange(today);

  // 1. Update shop settings
  await db
    .update(shopSettings)
    .set({
      shopName: 'Tiệm Cafe Sáng',
      shopAddress: '123 Nguyễn Huệ, Q.1, TP.HCM',
      kioskPin: '1234',
      qrStepSeconds: 30,
      requireSelfie: true,
      lateGraceMinutes: 5,
      earlyLeaveGraceMinutes: 5,
      penaltyMode: 'TIERED',
      penaltyTier1MaxMinutes: 15,
      penaltyTier1Amount: 20000,
      penaltyTier2Amount: 50000,
      absentPenaltyAmount: 100000,
    })
    .where(eq(shopSettings.id, 'default'));

  // 2. Seed Users
  const pwd123456 = await bcrypt.hash('123456', 10);
  const pwdAdmin = await bcrypt.hash('admin123', 10);

  const seedUsers = [
    {
      employeeCode: 'ADMIN',
      fullName: 'Trương Thịnh (Chủ quán)',
      phone: '0900000001',
      passwordHash: pwdAdmin,
      role: 'ADMIN',
      position: 'Chủ quán',
      hourlyRate: 0,
      bankBin: null,
      bankName: null,
      bankAccountNumber: null,
      bankAccountName: null,
    },
    {
      employeeCode: 'QL001',
      fullName: 'Trần Minh Quân',
      phone: '0900000002',
      passwordHash: pwd123456,
      role: 'MANAGER',
      position: 'Quản lý',
      hourlyRate: 35000,
      bankBin: '970422',
      bankName: 'MB Bank (Quân Đội)',
      bankAccountNumber: '0900000002',
      bankAccountName: 'TRAN MINH QUAN',
    },
    {
      employeeCode: 'NV001',
      fullName: 'Nguyễn Thảo Vy',
      phone: '0900000003',
      passwordHash: pwd123456,
      role: 'STAFF',
      position: 'Pha chế',
      hourlyRate: 28000,
      bankBin: '970422',
      bankName: 'MB Bank (Quân Đội)',
      bankAccountNumber: '0900000003',
      bankAccountName: 'NGUYEN THAO VY',
    },
    {
      employeeCode: 'NV002',
      fullName: 'Lê Hoàng Nam',
      phone: '0900000004',
      passwordHash: pwd123456,
      role: 'STAFF',
      position: 'Pha chế',
      hourlyRate: 26000,
      bankBin: '970436',
      bankName: 'Vietcombank',
      bankAccountNumber: '1029384756',
      bankAccountName: 'LE HOANG NAM',
    },
    {
      employeeCode: 'NV003',
      fullName: 'Phạm Gia Hân',
      phone: '0900000005',
      passwordHash: pwd123456,
      role: 'STAFF',
      position: 'Phục vụ',
      hourlyRate: 24000,
      bankBin: '970407',
      bankName: 'Techcombank',
      bankAccountNumber: '19034567890',
      bankAccountName: 'PHAM GIA HAN',
    },
    {
      employeeCode: 'NV004',
      fullName: 'Võ Đức Anh',
      phone: '0900000006',
      passwordHash: pwd123456,
      role: 'STAFF',
      position: 'Thu ngân',
      hourlyRate: 25000,
      bankBin: '970416',
      bankName: 'ACB',
      bankAccountNumber: '887766554',
      bankAccountName: 'VO DUC ANH',
    },
  ];

  const userIds: Record<string, string> = {};
  const monthStart = `${month}-01`;

  for (const u of seedUsers) {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.employeeCode, u.employeeCode))
      .limit(1);
    if (existing[0]) {
      userIds[u.employeeCode] = existing[0].id;
      continue;
    }
    const id = crypto.randomUUID();
    userIds[u.employeeCode] = id;
    await db.insert(users).values({
      id,
      ...u,
      isActive: true,
      hiredAt: monthStart,
    });
    if (u.hourlyRate > 0) {
      await db.insert(wageHistory).values({
        id: crypto.randomUUID(),
        userId: id,
        hourlyRate: u.hourlyRate,
        effectiveFrom: monthStart,
        note: 'Mức lương khởi điểm',
      });
    }
  }

  // 3. Shift Templates
  const tplData = [
    { name: 'Ca Sáng', code: 'SANG', startTime: '07:00', endTime: '12:00', requiredStaff: 2, color: '#d97706' },
    { name: 'Ca Chiều', code: 'CHIEU', startTime: '12:00', endTime: '17:00', requiredStaff: 2, color: '#0284c7' },
    { name: 'Ca Tối', code: 'TOI', startTime: '17:00', endTime: '22:30', requiredStaff: 2, color: '#7c3aed' },
    { name: 'Ca Full', code: 'FULL', startTime: '07:00', endTime: '17:00', requiredStaff: 1, color: '#059669' },
  ];
  const tplIds: Record<string, string> = {};
  for (const t of tplData) {
    const ex = await db.select().from(shiftTemplates).where(eq(shiftTemplates.code, t.code)).limit(1);
    if (ex[0]) {
      tplIds[t.code] = ex[0].id;
    } else {
      const id = crypto.randomUUID();
      tplIds[t.code] = id;
      await db.insert(shiftTemplates).values({ id, ...t, isOvernight: false, isActive: true });
    }
  }

  // 4. Allowance Types & Assign
  const existingAllowTypes = await db.select().from(allowanceTypes);
  if (existingAllowTypes.length === 0) {
    const mealId = crypto.randomUUID();
    const parkId = crypto.randomUUID();
    await db.insert(allowanceTypes).values([
      { id: mealId, name: 'Phụ cấp ăn ca', calcType: 'PER_SHIFT', defaultAmount: 20000, isActive: true },
      { id: parkId, name: 'Phụ cấp gửi xe', calcType: 'FIXED_MONTHLY', defaultAmount: 150000, isActive: true },
    ]);
    for (const code of ['QL001', 'NV001', 'NV002', 'NV003', 'NV004']) {
      if (!userIds[code]) continue;
      await db.insert(userAllowances).values([
        {
          id: crypto.randomUUID(),
          userId: userIds[code],
          allowanceTypeId: mealId,
          amount: 20000,
          effectiveFrom: monthStart,
          isActive: true,
        },
        {
          id: crypto.randomUUID(),
          userId: userIds[code],
          allowanceTypeId: parkId,
          amount: 150000,
          effectiveFrom: monthStart,
          isActive: true,
        },
      ]);
    }
  }

  // 5. Holiday sample
  const holidayDate = `${month}-24`;
  await db
    .insert(holidays)
    .values({
      id: crypto.randomUUID(),
      date: holidayDate,
      name: 'Ngày Lễ Đặc Biệt (x2)',
      multiplier: 2,
    })
    .onConflictDoNothing();

  // 6. Registration Window for next week
  const existingWins = await db.select().from(registrationWindows);
  if (existingWins.length === 0) {
    const nextWeek = getWeekRange(addDaysToDateStr(today, 7));
    await db.insert(registrationWindows).values({
      id: crypto.randomUUID(),
      title: `Đăng ký ca tuần sau (${nextWeek.weekStart} – ${nextWeek.weekEnd})`,
      weekStart: nextWeek.weekStart,
      weekEnd: nextWeek.weekEnd,
      deadline: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      status: 'OPEN',
      createdBy: userIds['ADMIN'],
    });
  }

  // 7. Shift Assignments for current week + Sample Attendance Records
  const existingAssigns = await db.select().from(shiftAssignments);
  if (existingAssigns.length === 0) {
    const staffRotation = [
      { code: 'NV001', tpl: 'SANG', name: 'Ca Sáng', start: '07:00', end: '12:00' },
      { code: 'NV003', tpl: 'SANG', name: 'Ca Sáng', start: '07:00', end: '12:00' },
      { code: 'NV002', tpl: 'CHIEU', name: 'Ca Chiều', start: '12:00', end: '17:00' },
      { code: 'NV004', tpl: 'TOI', name: 'Ca Tối', start: '17:00', end: '22:30' },
      { code: 'QL001', tpl: 'FULL', name: 'Ca Full', start: '07:00', end: '17:00' },
    ];

    for (const d of days) {
      for (const item of staffRotation) {
        const uid = userIds[item.code];
        if (!uid) continue;
        await db.insert(shiftAssignments).values({
          id: crypto.randomUUID(),
          userId: uid,
          shiftTemplateId: tplIds[item.tpl],
          workDate: d,
          shiftName: item.name,
          startTime: item.start,
          endTime: item.end,
          isOvernight: false,
          isPublished: true,
          createdBy: userIds['ADMIN'],
        });
      }
    }
  }

  // 8. Sample Attendance Records (past few days in current month)
  const existingAtt = await db.select().from(attendanceRecords);
  if (existingAtt.length === 0) {
    const dayNum = Number(today.slice(8, 10));
    const sampleDays = [
      Math.max(1, dayNum - 3),
      Math.max(1, dayNum - 2),
      Math.max(1, dayNum - 1),
    ]
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .map((n) => `${month}-${String(n).padStart(2, '0')}`);

    for (const d of sampleDays) {
      if (d === today) continue;
      // NV001: On time 07:00 - 12:00 (300m)
      await db.insert(attendanceRecords).values({
        id: crypto.randomUUID(),
        userId: userIds['NV001'],
        workDate: d,
        scheduledStart: '07:00',
        scheduledEnd: '12:00',
        checkInAt: parseVnDateTime(d, '06:57'),
        checkOutAt: parseVnDateTime(d, '12:02'),
        checkInMethod: 'QR_SELFIE',
        checkOutMethod: 'QR_SELFIE',
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        workedMinutes: 300,
        status: 'ON_TIME',
        note: 'Ca: Ca Sáng',
      });

      // NV002: Late 12 mins on first day, on time otherwise
      const isLateDay = d === sampleDays[0];
      await db.insert(attendanceRecords).values({
        id: crypto.randomUUID(),
        userId: userIds['NV002'],
        workDate: d,
        scheduledStart: '12:00',
        scheduledEnd: '17:00',
        checkInAt: parseVnDateTime(d, isLateDay ? '12:12' : '11:58'),
        checkOutAt: parseVnDateTime(d, '17:01'),
        checkInMethod: 'QR_SELFIE',
        checkOutMethod: 'QR_SELFIE',
        lateMinutes: isLateDay ? 12 : 0,
        earlyLeaveMinutes: 0,
        workedMinutes: isLateDay ? 288 : 300,
        status: isLateDay ? 'LATE' : 'ON_TIME',
        note: 'Ca: Ca Chiều',
      });

      // NV003: On time
      await db.insert(attendanceRecords).values({
        id: crypto.randomUUID(),
        userId: userIds['NV003'],
        workDate: d,
        scheduledStart: '07:00',
        scheduledEnd: '12:00',
        checkInAt: parseVnDateTime(d, '07:03'),
        checkOutAt: parseVnDateTime(d, '12:00'),
        checkInMethod: 'QR_SELFIE',
        checkOutMethod: 'QR_SELFIE',
        lateMinutes: 3,
        earlyLeaveMinutes: 0,
        workedMinutes: 297,
        status: 'ON_TIME',
        note: 'Ca: Ca Sáng',
      });

      // NV004: Missing checkout on last sample day
      const isMissing = d === sampleDays[sampleDays.length - 1];
      await db.insert(attendanceRecords).values({
        id: crypto.randomUUID(),
        userId: userIds['NV004'],
        workDate: d,
        scheduledStart: '17:00',
        scheduledEnd: '22:30',
        checkInAt: parseVnDateTime(d, '17:00'),
        checkOutAt: isMissing ? null : parseVnDateTime(d, '22:32'),
        checkInMethod: 'QR_SELFIE',
        checkOutMethod: isMissing ? null : 'QR_SELFIE',
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        workedMinutes: isMissing ? 0 : 330,
        status: isMissing ? 'MISSING_CHECKOUT' : 'ON_TIME',
        note: 'Ca: Ca Tối',
      });
    }

    // 9. Pending sample requests
    await db.insert(requests).values([
      {
        id: crypto.randomUUID(),
        userId: userIds['NV002'],
        type: 'LATE_EARLY',
        workDate: today,
        subType: 'LATE',
        requestedMinutes: 15,
        reason: 'Kẹt lịch thi giữa kỳ trên trường 15 phút',
        status: 'PENDING',
      },
      {
        id: crypto.randomUUID(),
        userId: userIds['NV004'],
        type: 'ATTENDANCE_FIX',
        workDate: sampleDays[sampleDays.length - 1] || today,
        proposedCheckOut: '22:30',
        reason: 'Quên bấm check-out lúc dọn quán đóng cửa',
        status: 'PENDING',
      },
    ]);

    // 10. Sample Payroll Adjustments (Bonus, Tip, Advance)
    await db.insert(payrollAdjustments).values([
      {
        id: crypto.randomUUID(),
        userId: userIds['NV001'],
        month,
        type: 'TIP',
        amount: 80000,
        occurredDate: today,
        note: 'Chia hũ tip tuần này',
        createdBy: userIds['ADMIN'],
      },
      {
        id: crypto.randomUUID(),
        userId: userIds['NV003'],
        month,
        type: 'ADVANCE',
        amount: 200000,
        occurredDate: today,
        note: 'Tạm ứng lương giữa tháng',
        createdBy: userIds['ADMIN'],
      },
    ]);
  }

  console.log('✅ Seed dữ liệu quán cafe hoàn tất!');
  console.log('   • Chủ quán (ADMIN): 0900000001 / admin123');
  console.log('   • Quản lý  (QL001): 0900000002 / 123456');
  console.log('   • Nhân viên(NV001): 0900000003 / 123456');
  console.log('   • Mã PIN Kiosk (/kiosk): 1234');
  console.log(`   • Tuần lịch đã xếp: ${weekStart} -> ${weekEnd}`);
}

runSeed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Seed lỗi:', err);
    process.exit(1);
  });
