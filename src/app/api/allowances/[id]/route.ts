import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { allowanceTypes, getDb, userAllowances } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get('kind') || 'assign';
    const db = await getDb();

    if (kind === 'type') {
      await db.update(allowanceTypes).set({ isActive: false }).where(eq(allowanceTypes.id, id));
    } else {
      await db.update(userAllowances).set({ isActive: false }).where(eq(userAllowances.id, id));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
