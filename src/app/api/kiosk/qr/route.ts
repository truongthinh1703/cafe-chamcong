import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { and, desc, eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { attendanceRecords, getDb, users } from '@/db';
import { getSessionUser, handleApiError } from '@/lib/auth';
import { generateKioskToken } from '@/lib/qr';
import { getShopSettings } from '@/lib/settings';

export async function GET() {
  try {
    const [session, cookieStore] = await Promise.all([getSessionUser(), cookies()]);
    const isAdminOrManager = session?.role === 'ADMIN' || session?.role === 'MANAGER';
    const pinUnlocked = cookieStore.get('cafe_kiosk_unlocked')?.value === '1';

    if (!isAdminOrManager && !pinUnlocked) {
      return NextResponse.json({ locked: true }, { status: 401 });
    }

    const db = await getDb();
    const [settings, workingRows] = await Promise.all([
      getShopSettings(db),
      db
        .select({
          id: attendanceRecords.id,
          userId: attendanceRecords.userId,
          checkInAt: attendanceRecords.checkInAt,
          scheduledStart: attendanceRecords.scheduledStart,
          scheduledEnd: attendanceRecords.scheduledEnd,
          lateMinutes: attendanceRecords.lateMinutes,
          fullName: users.fullName,
          position: users.position,
        })
        .from(attendanceRecords)
        .innerJoin(users, eq(attendanceRecords.userId, users.id))
        .where(and(eq(attendanceRecords.status, 'WORKING')))
        .orderBy(desc(attendanceRecords.checkInAt)),
    ]);

    const nowMs = Date.now();
    const qrPayload = generateKioskToken(settings.kioskSecret, nowMs, settings.qrStepSeconds);

    const svg = await QRCode.toString(qrPayload.token, {
      type: 'svg',
      margin: 2,
      color: { dark: '#2c1810', light: '#ffffff' },
    });
    const qrDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

    return NextResponse.json({
      locked: false,
      shopName: settings.shopName,
      shopAddress: settings.shopAddress,
      serverNowMs: nowMs,
      ...qrPayload,
      qrDataUrl,
      workingNow: workingRows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
