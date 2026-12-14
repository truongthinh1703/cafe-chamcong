import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { and, eq, gte, lte } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, registrationWindows, shiftAvailabilities } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

const saveSchema = z.object({
  windowId: z.string().min(1),
  slots: z.array(
    z.object({
      workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      shiftTemplateId: z.string().min(1),
      note: z.string().optional(),
    })
  ),
});

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const windowId = searchParams.get('windowId');
    const weekStart = searchParams.get('weekStart');
    const weekEnd = searchParams.get('weekEnd');
    const db = await getDb();

    if (windowId) {
      const rows = await db
        .select()
        .from(shiftAvailabilities)
        .where(
          user.role === 'STAFF'
            ? and(
                eq(shiftAvailabilities.windowId, windowId),
                eq(shiftAvailabilities.userId, user.id)
              )
            : eq(shiftAvailabilities.windowId, windowId)
        );
      return NextResponse.json({ availabilities: rows });
    }

    if (weekStart && weekEnd) {
      const rows = await db
        .select()
        .from(shiftAvailabilities)
        .where(
          and(
            gte(shiftAvailabilities.workDate, weekStart),
            lte(shiftAvailabilities.workDate, weekEnd),
            ...(user.role === 'STAFF' ? [eq(shiftAvailabilities.userId, user.id)] : [])
          )
        );
      return NextResponse.json({ availabilities: rows });
    }

    return NextResponse.json({ availabilities: [] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = saveSchema.parse(await req.json());
    const db = await getDb();

    const winRows = await db
      .select()
      .from(registrationWindows)
      .where(eq(registrationWindows.id, body.windowId))
      .limit(1);
    const win = winRows[0];
    if (!win) {
      return NextResponse.json({ error: 'Không tìm thấy đợt đăng ký ca.' }, { status: 404 });
    }
    if (win.status !== 'OPEN' || new Date(win.deadline).getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Đợt đăng ký ca này đã đóng hoặc hết hạn.' },
        { status: 400 }
      );
    }

    // Replace user's selections for this window cleanly
    await db
      .delete(shiftAvailabilities)
      .where(
        and(
          eq(shiftAvailabilities.windowId, body.windowId),
          eq(shiftAvailabilities.userId, user.id)
        )
      );

    const uniqueKeys = new Set<string>();
    const toInsert = [];
    for (const s of body.slots) {
      if (s.workDate < win.weekStart || s.workDate > win.weekEnd) continue;
      const key = `${s.workDate}:${s.shiftTemplateId}`;
      if (uniqueKeys.has(key)) continue;
      uniqueKeys.add(key);
      toInsert.push({
        id: crypto.randomUUID(),
        windowId: body.windowId,
        userId: user.id,
        workDate: s.workDate,
        shiftTemplateId: s.shiftTemplateId,
        note: s.note || null,
      });
    }

    if (toInsert.length > 0) {
      await db.insert(shiftAvailabilities).values(toInsert);
    }

    return NextResponse.json({ count: toInsert.length });
  } catch (err) {
    return handleApiError(err);
  }
}
