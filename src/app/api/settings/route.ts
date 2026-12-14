import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, shopSettings } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { getShopSettings } from '@/lib/settings';
import { logAudit } from '@/lib/audit';

const updateSchema = z.object({
  shopName: z.string().min(1).max(120).optional(),
  shopAddress: z.string().max(250).optional(),
  kioskPin: z.string().min(4).max(12).optional(),
  rotateKioskSecret: z.boolean().optional(),
  qrStepSeconds: z.number().int().min(15).max(120).optional(),
  requireSelfie: z.boolean().optional(),
  enableGpsCheck: z.boolean().optional(),
  gpsLat: z.number().nullable().optional(),
  gpsLng: z.number().nullable().optional(),
  gpsRadiusMeters: z.number().int().min(20).max(1000).optional(),
  gpsStrictMode: z.boolean().optional(),
  lateGraceMinutes: z.number().int().min(0).max(60).optional(),
  earlyLeaveGraceMinutes: z.number().int().min(0).max(60).optional(),
  roundingMinutes: z.number().int().min(1).max(30).optional(),
  penaltyMode: z.enum(['TIERED', 'PER_MINUTE']).optional(),
  penaltyPerMinute: z.number().int().min(0).optional(),
  penaltyTier1MaxMinutes: z.number().int().min(1).max(120).optional(),
  penaltyTier1Amount: z.number().int().min(0).optional(),
  penaltyTier2Amount: z.number().int().min(0).optional(),
  absentPenaltyAmount: z.number().int().min(0).optional(),
  missingCheckoutAfterMinutes: z.number().int().min(30).max(720).optional(),
  telegramBotToken: z.string().nullable().optional(),
  telegramChatId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const db = await getDb();
    const s = await getShopSettings(db);

    if (user.role === 'ADMIN') {
      return NextResponse.json({ settings: s });
    }
    return NextResponse.json({
      settings: {
        shopName: s.shopName,
        shopAddress: s.shopAddress,
        qrStepSeconds: s.qrStepSeconds,
        requireSelfie: s.requireSelfie,
        enableGpsCheck: s.enableGpsCheck,
        lateGraceMinutes: s.lateGraceMinutes,
        earlyLeaveGraceMinutes: s.earlyLeaveGraceMinutes,
        roundingMinutes: s.roundingMinutes,
        missingCheckoutAfterMinutes: s.missingCheckoutAfterMinutes,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN']);
    const body = updateSchema.parse(await req.json());
    const db = await getDb();
    const current = await getShopSettings(db);

    const { rotateKioskSecret, ...rest } = body;
    const updates: Partial<typeof shopSettings.$inferInsert> = {
      ...rest,
      updatedAt: new Date(),
    };
    if (rotateKioskSecret) {
      updates.kioskSecret = crypto.randomBytes(24).toString('hex');
    }

    await db.update(shopSettings).set(updates).where(eq(shopSettings.id, 'default'));
    const updated = await getShopSettings(db);

    await logAudit(db, {
      actor,
      action: 'UPDATE_SETTINGS',
      entityType: 'shop_settings',
      entityId: 'default',
      summary: rotateKioskSecret
        ? 'Cập nhật cấu hình quán & đổi khóa bảo mật QR Kiosk'
        : 'Cập nhật cấu hình quán và quy tắc chấm công',
      oldValue: {
        shopName: current.shopName,
        penaltyMode: current.penaltyMode,
        lateGraceMinutes: current.lateGraceMinutes,
      },
      newValue: {
        shopName: updated.shopName,
        penaltyMode: updated.penaltyMode,
        lateGraceMinutes: updated.lateGraceMinutes,
      },
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
