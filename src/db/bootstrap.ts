export const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS shop_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  shop_name TEXT NOT NULL DEFAULT 'Tiệm Cafe',
  shop_address TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  kiosk_secret TEXT NOT NULL,
  kiosk_pin TEXT NOT NULL DEFAULT '1234',
  qr_step_seconds INTEGER NOT NULL DEFAULT 30,
  require_selfie BOOLEAN NOT NULL DEFAULT TRUE,
  enable_gps_check BOOLEAN NOT NULL DEFAULT FALSE,
  gps_lat REAL,
  gps_lng REAL,
  gps_radius_meters INTEGER NOT NULL DEFAULT 80,
  gps_strict_mode BOOLEAN NOT NULL DEFAULT FALSE,
  late_grace_minutes INTEGER NOT NULL DEFAULT 5,
  early_leave_grace_minutes INTEGER NOT NULL DEFAULT 5,
  rounding_minutes INTEGER NOT NULL DEFAULT 1,
  penalty_mode TEXT NOT NULL DEFAULT 'TIERED',
  penalty_per_minute INTEGER NOT NULL DEFAULT 2000,
  penalty_tier1_max_minutes INTEGER NOT NULL DEFAULT 15,
  penalty_tier1_amount INTEGER NOT NULL DEFAULT 20000,
  penalty_tier2_amount INTEGER NOT NULL DEFAULT 50000,
  absent_penalty_amount INTEGER NOT NULL DEFAULT 100000,
  missing_checkout_after_minutes INTEGER NOT NULL DEFAULT 120,
  telegram_bot_token TEXT,
  telegram_chat_id TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'STAFF',
  position TEXT NOT NULL DEFAULT 'Phục vụ',
  hourly_rate INTEGER NOT NULL DEFAULT 25000,
  bank_bin TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  hired_at TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);

CREATE TABLE IF NOT EXISTS wage_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hourly_rate INTEGER NOT NULL,
  effective_from TEXT NOT NULL,
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS wage_history_user_date_idx ON wage_history(user_id, effective_from);

CREATE TABLE IF NOT EXISTS shift_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  required_staff INTEGER NOT NULL DEFAULT 2,
  color TEXT NOT NULL DEFAULT '#b07847',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registration_windows (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  week_start TEXT NOT NULL,
  week_end TEXT NOT NULL,
  deadline TIMESTAMP NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_by TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shift_availabilities (
  id TEXT PRIMARY KEY,
  window_id TEXT NOT NULL REFERENCES registration_windows(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  shift_template_id TEXT NOT NULL REFERENCES shift_templates(id) ON DELETE CASCADE,
  note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS avail_unique_idx ON shift_availabilities(window_id, user_id, work_date, shift_template_id);

CREATE TABLE IF NOT EXISTS shift_assignments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift_template_id TEXT REFERENCES shift_templates(id) ON DELETE SET NULL,
  work_date TEXT NOT NULL,
  shift_name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS shift_assign_user_date_idx ON shift_assignments(user_id, work_date);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift_assignment_id TEXT REFERENCES shift_assignments(id) ON DELETE SET NULL,
  work_date TEXT NOT NULL,
  scheduled_start TEXT,
  scheduled_end TEXT,
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  check_in_at TIMESTAMP,
  check_out_at TIMESTAMP,
  check_in_method TEXT,
  check_out_method TEXT,
  check_in_selfie_url TEXT,
  check_out_selfie_url TEXT,
  check_in_gps_lat REAL,
  check_in_gps_lng REAL,
  check_in_distance_m INTEGER,
  gps_flag BOOLEAN NOT NULL DEFAULT FALSE,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,
  excused_late_minutes INTEGER NOT NULL DEFAULT 0,
  excused_early_minutes INTEGER NOT NULL DEFAULT 0,
  worked_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'WORKING',
  note TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS attendance_user_date_idx ON attendance_records(user_id, work_date);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON attendance_records(work_date);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  work_date TEXT NOT NULL,
  shift_assignment_id TEXT,
  attendance_record_id TEXT,
  leave_paid BOOLEAN NOT NULL DEFAULT FALSE,
  sub_type TEXT,
  requested_minutes INTEGER,
  target_user_id TEXT,
  target_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  proposed_check_in TEXT,
  proposed_check_out TEXT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewed_by TEXT,
  reviewed_at TIMESTAMP,
  review_note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS requests_user_status_idx ON requests(user_id, status);

CREATE TABLE IF NOT EXISTS holidays (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  multiplier REAL NOT NULL DEFAULT 2.0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS allowance_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  calc_type TEXT NOT NULL DEFAULT 'PER_SHIFT',
  default_amount INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_allowances (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  allowance_type_id TEXT NOT NULL REFERENCES allowance_types(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS user_allowances_user_idx ON user_allowances(user_id);

CREATE TABLE IF NOT EXISTS payroll_adjustments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  occurred_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payroll_adj_month_user_idx ON payroll_adjustments(month, user_id);

CREATE TABLE IF NOT EXISTS payroll_periods (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  total_gross INTEGER NOT NULL DEFAULT 0,
  total_deductions INTEGER NOT NULL DEFAULT 0,
  total_net INTEGER NOT NULL DEFAULT 0,
  approved_by TEXT,
  approved_at TIMESTAMP,
  note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payroll_items (
  id TEXT PRIMARY KEY,
  period_id TEXT NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  total_shifts INTEGER NOT NULL DEFAULT 0,
  total_worked_minutes INTEGER NOT NULL DEFAULT 0,
  late_count INTEGER NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_count INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,
  absent_count INTEGER NOT NULL DEFAULT 0,
  missing_checkout_count INTEGER NOT NULL DEFAULT 0,
  on_time_rate REAL NOT NULL DEFAULT 100,
  attendance_grade TEXT NOT NULL DEFAULT 'XUAT_SAC',
  base_pay INTEGER NOT NULL DEFAULT 0,
  holiday_bonus_pay INTEGER NOT NULL DEFAULT 0,
  allowance_pay INTEGER NOT NULL DEFAULT 0,
  bonus_pay INTEGER NOT NULL DEFAULT 0,
  tip_pay INTEGER NOT NULL DEFAULT 0,
  late_penalty INTEGER NOT NULL DEFAULT 0,
  absent_penalty INTEGER NOT NULL DEFAULT 0,
  other_deduction INTEGER NOT NULL DEFAULT 0,
  advance_deduction INTEGER NOT NULL DEFAULT 0,
  net_pay INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  paid_at TIMESTAMP,
  snapshot_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS payroll_items_period_user_idx ON payroll_items(period_id, user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notif_user_read_idx ON notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_created_idx ON audit_logs(created_at);
`;
