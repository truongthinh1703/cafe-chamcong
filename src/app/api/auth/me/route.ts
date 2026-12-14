import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, notifications, users } from '@/db';
import { getSessionUser, handleApiError } from '@/lib/auth';
import { getShopSettings } from '@/lib/settings';

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ user: null });
    }
    const db = await getDb();
    const [userRows, settings, unreadRows] = await Promise.all([
      db.select().from(users).where(eq(users.id, session.id)).limit(1),
      getShopSettings(db),
      db
        .select({ id: notifications.id })
        .from(notifications)
        .where(and(eq(notifications.userId, session.id), eq(notifications.isRead, false))),
    ]);

    const u = userRows[0];
    if (!u || !u.isActive) {
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({
      user: {
        id: u.id,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        phone: u.phone,
        role: u.role,
        position: u.position,
        hourlyRate: u.hourlyRate,
        bankBin: u.bankBin,
        bankName: u.bankName,
        bankAccountNumber: u.bankAccountNumber,
        bankAccountName: u.bankAccountName,
      },
      shopName: settings.shopName,
      unreadNotifications: unreadRows.length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
