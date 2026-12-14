import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, registrationWindows, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { createNotification, logAudit } from '@/lib/audit';
import { formatVnShortDate, getWeekRange } from '@/lib/time';

const createSchema = z.object({
  title: z.string().min(1).optional(),
  weekDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deadline: z.string().min(1),
});

export async function GET() {
  try {
    await requireAuth();
    const db = await getDb();
    const list = await db
      .select()
      .from(registrationWindows)
      .orderBy(desc(registrationWindows.weekStart));

    // Auto-close expired OPEN windows
    const now = new Date();
    const normalized = [];
    for (const w of list) {
      if (w.status === 'OPEN' && new Date(w.deadline).getTime() < now.getTime()) {
        await db
          .update(registrationWindows)
          .set({ status: 'CLOSED' })
          .where(eq(registrationWindows.id, w.id));
        normalized.push({ ...w, status: 'CLOSED' });
      } else {
        normalized.push(w);
      }
    }

    return NextResponse.json({ windows: normalized });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const body = createSchema.parse(await req.json());
    const db = await getDb();
    const { weekStart, weekEnd } = getWeekRange(body.weekDate);

    const id = crypto.randomUUID();
    const title =
      body.title?.trim() ||
      `Đăng ký ca tuần ${formatVnShortDate(weekStart)} – ${formatVnShortDate(weekEnd)}`;
    const deadlineDt = new Date(body.deadline);
    if (Number.isNaN(deadlineDt.getTime())) {
      return NextResponse.json({ error: 'Hạn đăng ký không hợp lệ.' }, { status: 400 });
    }

    await db.insert(registrationWindows).values({
      id,
      title,
      weekStart,
      weekEnd,
      deadline: deadlineDt,
      status: 'OPEN',
      createdBy: actor.id,
    });

    const activeStaff = await db.select({ id: users.id }).from(users).where(eq(users.isActive, true));
    for (const s of activeStaff) {
      if (s.id === actor.id) continue;
      await createNotification(db, {
        userId: s.id,
        title: 'Mở đợt đăng ký ca mới',
        message: `${title}. Vui lòng đăng ký ca rảnh trước hạn.`,
        link: '/staff/schedule',
      });
    }

    await logAudit(db, {
      actor,
      action: 'CREATE_REGISTRATION_WINDOW',
      entityType: 'registration_windows',
      entityId: id,
      summary: `Mở đợt đăng ký ca: ${title}`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
