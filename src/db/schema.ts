import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  real,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const shopSettings = pgTable('shop_settings', {
  id: text('id').primaryKey().default('default'),
  shopName: text('shop_name').notNull().default('Tiệm Cafe'),
  shopAddress: text('shop_address').notNull().default(''),
  timezone: text('timezone').notNull().default('Asia/Ho_Chi_Minh'),
  kioskSecret: text('kiosk_secret').notNull(),
  kioskPin: text('kiosk_pin').notNull().default('1234'),
  qrStepSeconds: integer('qr_step_seconds').notNull().default(30),
  requireSelfie: boolean('require_selfie').notNull().default(true),
  enableGpsCheck: boolean('enable_gps_check').notNull().default(false),
  gpsLat: real('gps_lat'),
  gpsLng: real('gps_lng'),
  gpsRadiusMeters: integer('gps_radius_meters').notNull().default(80),
  gpsStrictMode: boolean('gps_strict_mode').notNull().default(false),
  lateGraceMinutes: integer('late_grace_minutes').notNull().default(5),
  earlyLeaveGraceMinutes: integer('early_leave_grace_minutes').notNull().default(5),
  roundingMinutes: integer('rounding_minutes').notNull().default(1),
  penaltyMode: text('penalty_mode').notNull().default('TIERED'), // TIERED | PER_MINUTE
  penaltyPerMinute: integer('penalty_per_minute').notNull().default(2000),
  penaltyTier1MaxMinutes: integer('penalty_tier1_max_minutes').notNull().default(15),
  penaltyTier1Amount: integer('penalty_tier1_amount').notNull().default(20000),
  penaltyTier2Amount: integer('penalty_tier2_amount').notNull().default(50000),
  absentPenaltyAmount: integer('absent_penalty_amount').notNull().default(100000),
  missingCheckoutAfterMinutes: integer('missing_checkout_after_minutes').notNull().default(120),
  telegramBotToken: text('telegram_bot_token'),
  telegramChatId: text('telegram_chat_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    employeeCode: text('employee_code').notNull().unique(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('STAFF'), // ADMIN | MANAGER | STAFF
    position: text('position').notNull().default('Phục vụ'),
    hourlyRate: integer('hourly_rate').notNull().default(25000),
    bankBin: text('bank_bin'),
    bankName: text('bank_name'),
    bankAccountNumber: text('bank_account_number'),
    bankAccountName: text('bank_account_name'),
    isActive: boolean('is_active').notNull().default(true),
    hiredAt: text('hired_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('users_role_idx').on(t.role)]
);

export const wageHistory = pgTable(
  'wage_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    hourlyRate: integer('hourly_rate').notNull(),
    effectiveFrom: text('effective_from').notNull(), // YYYY-MM-DD
    note: text('note'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('wage_history_user_date_idx').on(t.userId, t.effectiveFrom)]
);

export const shiftTemplates = pgTable('shift_templates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  startTime: text('start_time').notNull(), // HH:mm
  endTime: text('end_time').notNull(), // HH:mm
  isOvernight: boolean('is_overnight').notNull().default(false),
  requiredStaff: integer('required_staff').notNull().default(2),
  color: text('color').notNull().default('#b07847'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const registrationWindows = pgTable('registration_windows', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  weekStart: text('week_start').notNull(), // YYYY-MM-DD (Monday)
  weekEnd: text('week_end').notNull(), // YYYY-MM-DD (Sunday)
  deadline: timestamp('deadline').notNull(),
  status: text('status').notNull().default('OPEN'), // OPEN | CLOSED | PUBLISHED
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shiftAvailabilities = pgTable(
  'shift_availabilities',
  {
    id: text('id').primaryKey(),
    windowId: text('window_id')
      .notNull()
      .references(() => registrationWindows.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    shiftTemplateId: text('shift_template_id')
      .notNull()
      .references(() => shiftTemplates.id, { onDelete: 'cascade' }),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('avail_unique_idx').on(t.windowId, t.userId, t.workDate, t.shiftTemplateId),
  ]
);

export const shiftAssignments = pgTable(
  'shift_assignments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shiftTemplateId: text('shift_template_id').references(() => shiftTemplates.id, {
      onDelete: 'set null',
    }),
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    shiftName: text('shift_name').notNull(),
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    isOvernight: boolean('is_overnight').notNull().default(false),
    isPublished: boolean('is_published').notNull().default(true),
    note: text('note'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('shift_assign_user_date_idx').on(t.userId, t.workDate)]
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shiftAssignmentId: text('shift_assignment_id').references(() => shiftAssignments.id, {
      onDelete: 'set null',
    }),
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    scheduledStart: text('scheduled_start'),
    scheduledEnd: text('scheduled_end'),
    isOvernight: boolean('is_overnight').notNull().default(false),
    checkInAt: timestamp('check_in_at'),
    checkOutAt: timestamp('check_out_at'),
    checkInMethod: text('check_in_method'), // QR_SELFIE | MANUAL
    checkOutMethod: text('check_out_method'), // QR_SELFIE | MANUAL
    checkInSelfieUrl: text('check_in_selfie_url'),
    checkOutSelfieUrl: text('check_out_selfie_url'),
    checkInGpsLat: real('check_in_gps_lat'),
    checkInGpsLng: real('check_in_gps_lng'),
    checkInDistanceM: integer('check_in_distance_m'),
    gpsFlag: boolean('gps_flag').notNull().default(false),
    lateMinutes: integer('late_minutes').notNull().default(0),
    earlyLeaveMinutes: integer('early_leave_minutes').notNull().default(0),
    excusedLateMinutes: integer('excused_late_minutes').notNull().default(0),
    excusedEarlyMinutes: integer('excused_early_minutes').notNull().default(0),
    workedMinutes: integer('worked_minutes').notNull().default(0),
    status: text('status').notNull().default('WORKING'),
    // WORKING | ON_TIME | LATE | EARLY_LEAVE | LATE_AND_EARLY | MISSING_CHECKOUT | ABSENT | LEAVE_APPROVED
    note: text('note'),
    idempotencyKey: text('idempotency_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('attendance_user_date_idx').on(t.userId, t.workDate),
    index('attendance_date_idx').on(t.workDate),
  ]
);

export const requests = pgTable(
  'requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // LEAVE | LATE_EARLY | SHIFT_SWAP | ATTENDANCE_FIX
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    shiftAssignmentId: text('shift_assignment_id'),
    attendanceRecordId: text('attendance_record_id'),
    leavePaid: boolean('leave_paid').notNull().default(false),
    subType: text('sub_type'), // LATE | EARLY
    requestedMinutes: integer('requested_minutes'),
    targetUserId: text('target_user_id'),
    targetAccepted: boolean('target_accepted').notNull().default(false),
    proposedCheckIn: text('proposed_check_in'), // HH:mm
    proposedCheckOut: text('proposed_check_out'), // HH:mm
    reason: text('reason').notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
    reviewedBy: text('reviewed_by'),
    reviewedAt: timestamp('reviewed_at'),
    reviewNote: text('review_note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('requests_user_status_idx').on(t.userId, t.status)]
);

export const holidays = pgTable('holidays', {
  id: text('id').primaryKey(),
  date: text('date').notNull().unique(), // YYYY-MM-DD
  name: text('name').notNull(),
  multiplier: real('multiplier').notNull().default(2.0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const allowanceTypes = pgTable('allowance_types', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  calcType: text('calc_type').notNull().default('PER_SHIFT'), // PER_SHIFT | FIXED_MONTHLY
  defaultAmount: integer('default_amount').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userAllowances = pgTable(
  'user_allowances',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    allowanceTypeId: text('allowance_type_id')
      .notNull()
      .references(() => allowanceTypes.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    effectiveFrom: text('effective_from').notNull(), // YYYY-MM-DD
    effectiveTo: text('effective_to'), // YYYY-MM-DD | null
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('user_allowances_user_idx').on(t.userId)]
);

export const payrollAdjustments = pgTable(
  'payroll_adjustments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text('month').notNull(), // YYYY-MM
    type: text('type').notNull(), // BONUS | TIP | DEDUCTION | ADVANCE
    amount: integer('amount').notNull(),
    occurredDate: text('occurred_date').notNull(), // YYYY-MM-DD
    note: text('note').notNull().default(''),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('payroll_adj_month_user_idx').on(t.month, t.userId)]
);

export const payrollPeriods = pgTable('payroll_periods', {
  id: text('id').primaryKey(),
  month: text('month').notNull().unique(), // YYYY-MM
  status: text('status').notNull().default('DRAFT'), // DRAFT | CALCULATED | APPROVED | PAID
  totalGross: integer('total_gross').notNull().default(0),
  totalDeductions: integer('total_deductions').notNull().default(0),
  totalNet: integer('total_net').notNull().default(0),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at'),
  note: text('note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payrollItems = pgTable(
  'payroll_items',
  {
    id: text('id').primaryKey(),
    periodId: text('period_id')
      .notNull()
      .references(() => payrollPeriods.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    month: text('month').notNull(), // YYYY-MM
    totalShifts: integer('total_shifts').notNull().default(0),
    totalWorkedMinutes: integer('total_worked_minutes').notNull().default(0),
    lateCount: integer('late_count').notNull().default(0),
    lateMinutes: integer('late_minutes').notNull().default(0),
    earlyLeaveCount: integer('early_leave_count').notNull().default(0),
    earlyLeaveMinutes: integer('early_leave_minutes').notNull().default(0),
    absentCount: integer('absent_count').notNull().default(0),
    missingCheckoutCount: integer('missing_checkout_count').notNull().default(0),
    onTimeRate: real('on_time_rate').notNull().default(100),
    attendanceGrade: text('attendance_grade').notNull().default('XUAT_SAC'),
    basePay: integer('base_pay').notNull().default(0),
    holidayBonusPay: integer('holiday_bonus_pay').notNull().default(0),
    allowancePay: integer('allowance_pay').notNull().default(0),
    bonusPay: integer('bonus_pay').notNull().default(0),
    tipPay: integer('tip_pay').notNull().default(0),
    latePenalty: integer('late_penalty').notNull().default(0),
    absentPenalty: integer('absent_penalty').notNull().default(0),
    otherDeduction: integer('other_deduction').notNull().default(0),
    advanceDeduction: integer('advance_deduction').notNull().default(0),
    netPay: integer('net_pay').notNull().default(0),
    paymentStatus: text('payment_status').notNull().default('UNPAID'), // UNPAID | PAID
    paidAt: timestamp('paid_at'),
    snapshotJson: jsonb('snapshot_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('payroll_items_period_user_idx').on(t.periodId, t.userId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    link: text('link'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('notif_user_read_idx').on(t.userId, t.isRead)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actorId: text('actor_id'),
    actorName: text('actor_name').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    summary: text('summary').notNull(),
    oldValue: jsonb('old_value'),
    newValue: jsonb('new_value'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_created_idx').on(t.createdAt)]
);
