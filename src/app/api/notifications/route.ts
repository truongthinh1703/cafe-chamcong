import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, notifications } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function GET() {
  try {
    const user = await requireAuth();
    const db = await getDb();
    const list = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return NextResponse.json({ notifications: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH() {
  try {
    const user = await requireAuth();
    const db = await getDb();
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, user.id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
