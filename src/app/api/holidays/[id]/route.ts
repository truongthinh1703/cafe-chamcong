import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, holidays } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const db = await getDb();
    await db.delete(holidays).where(eq(holidays.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
