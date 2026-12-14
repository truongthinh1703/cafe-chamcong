import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, shiftTemplates } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

const patchSchema = z.object({
  name: z.string().min(1).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  isOvernight: z.boolean().optional(),
  requiredStaff: z.number().int().min(1).optional(),
  color: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());
    const db = await getDb();
    await db.update(shiftTemplates).set(body).where(eq(shiftTemplates.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const db = await getDb();
    await db.update(shiftTemplates).set({ isActive: false }).where(eq(shiftTemplates.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
