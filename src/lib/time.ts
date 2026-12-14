export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const VN_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

export function formatVnDate(date: Date = new Date()): string {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vn.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatVnMonth(date: Date = new Date()): string {
  return formatVnDate(date).slice(0, 7);
}

export function formatVnTime(date: Date | string | null | undefined): string {
  if (!date) return '--:--';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '--:--';
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const mm = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatVnDateTime(date: Date | string | null | undefined): string {
  if (!date) return '--';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '--';
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vn.getUTCFullYear();
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const min = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatVnShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}`;
}

export function formatVnFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function getWeekdayLabel(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00+07:00`);
  const vn = new Date(dt.getTime() + VN_OFFSET_MS);
  return VN_WEEKDAYS[vn.getUTCDay()];
}

/**
 * Parse a Vietnam local date (YYYY-MM-DD) and time (HH:mm) into a UTC Date object.
 */
export function parseVnDateTime(workDate: string, hhmm: string, addDays = 0): Date {
  const [y, m, d] = workDate.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const utcMs = Date.UTC(y, m - 1, d + addDays, hh, mm, 0, 0) - VN_OFFSET_MS;
  return new Date(utcMs);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns Monday..Sunday date range (YYYY-MM-DD) for the week containing `dateStr`.
 */
export function getWeekRange(dateStr?: string): {
  weekStart: string;
  weekEnd: string;
  days: string[];
} {
  const base = dateStr || formatVnDate();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const weekStart = addDaysToDateStr(base, diffToMonday);
  const days = Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStart, i));
  return {
    weekStart,
    weekEnd: days[6],
    days,
  };
}

export function getMonthDateRange(monthStr: string): { startDate: string; endDate: string } {
  const [y, m] = monthStr.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    startDate: `${monthStr}-01`,
    endDate: `${monthStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatVnd(amount: number): string {
  const rounded = Math.round(amount || 0);
  return `${rounded.toLocaleString('vi-VN')}đ`;
}

export function formatMinutesToHours(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}p`;
}

export function isTimeRangeOverlapping(
  startA: string,
  endA: string,
  overnightA: boolean,
  startB: string,
  endB: string,
  overnightB: boolean
): boolean {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  const a1 = toMin(startA);
  const a2 = toMin(endA) + (overnightA ? 1440 : 0);
  const b1 = toMin(startB);
  const b2 = toMin(endB) + (overnightB ? 1440 : 0);
  return a1 < b2 && b1 < a2;
}
