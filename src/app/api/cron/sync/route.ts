import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, registrationWindows } from '@/db';
import { getSessionUser, handleApiError } from '@/lib/auth';
import { syncMissingCheckouts } from '@/lib/payroll-service';

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim();
    const session = await getSessionUser();
    const allowed =
      (cronSecret && authHeader === `Bearer ${cronSecret}`) ||
      session?.role === 'ADMIN';

    if (!allowed) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDb();
    const flaggedMissing = await syncMissingCheckouts(db);

    const openWins = await db
      .select()
      .from(registrationWindows)
      .where(eq(registrationWindows.status, 'OPEN'));
    let closedWindows = 0;
    const now = Date.now();
    for (const w of openWins) {
      if (new Date(w.deadline).getTime() < now) {
        await db
          .update(registrationWindows)
          .set({ status: 'CLOSED' })
          .where(eq(registrationWindows.id, w.id));
        closedWindows += 1;
      }
    }

    return NextResponse.json({ ok: true, flaggedMissing, closedWindows });
  } catch (err) {
    return handleApiError(err);
  }
}
