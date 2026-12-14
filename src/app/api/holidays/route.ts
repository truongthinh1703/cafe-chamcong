import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, holidays } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ (YYYY-MM-DD).'),
  name: z.string().min(1, 'Vui lòng nhập tên ngày lễ.'),
  multiplier: z.number().min(1).max(5).default(2),
});

export async function GET() {
  try {
    await requireAuth();
    const db = await getDb();
    const list = await db.select().from(holidays).orderBy(asc(holidays.date));
    return NextResponse.json({ holidays: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN']);
    const body = schema.parse(await req.json());
    const db = await getDb();
    const id = crypto.randomUUID();
    await db.insert(holidays).values({
      id,
      date: body.date,
      name: body.name.trim(),
      multiplier: body.multiplier,
    });
    await logAudit(db, {
      actor,
      action: 'CREATE_HOLIDAY',
      entityType: 'holidays',
      entityId: id,
      summary: `Thêm ngày lễ ${body.name} (${body.date}) x${body.multiplier}`,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
