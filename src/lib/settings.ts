import { eq } from 'drizzle-orm';
import { shopSettings, type AppDb } from '@/db';
import type { AttendanceRules } from './attendance-engine';

export type ShopSettingsRow = typeof shopSettings.$inferSelect;

export async function getShopSettings(db: AppDb): Promise<ShopSettingsRow> {
  const rows = await db
    .select()
    .from(shopSettings)
    .where(eq(shopSettings.id, 'default'))
    .limit(1);
  if (!rows[0]) {
    throw new Error('Không tìm thấy cấu hình quán.');
  }
  return rows[0];
}

export function extractAttendanceRules(settings: ShopSettingsRow): AttendanceRules {
  return {
    lateGraceMinutes: settings.lateGraceMinutes,
    earlyLeaveGraceMinutes: settings.earlyLeaveGraceMinutes,
    roundingMinutes: settings.roundingMinutes,
    penaltyMode: settings.penaltyMode,
    penaltyPerMinute: settings.penaltyPerMinute,
    penaltyTier1MaxMinutes: settings.penaltyTier1MaxMinutes,
    penaltyTier1Amount: settings.penaltyTier1Amount,
    penaltyTier2Amount: settings.penaltyTier2Amount,
    absentPenaltyAmount: settings.absentPenaltyAmount,
    missingCheckoutAfterMinutes: settings.missingCheckoutAfterMinutes,
  };
}
