import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, registrationWindows } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

const patchSchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'PUBLISHED']),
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
    await db
      .update(registrationWindows)
      .set({ status: body.status })
      .where(eq(registrationWindows.id, id));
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
    await db.delete(registrationWindows).where(eq(registrationWindows.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
