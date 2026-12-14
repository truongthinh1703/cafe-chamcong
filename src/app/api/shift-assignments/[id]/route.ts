import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, shiftAssignments } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const db = await getDb();
    await db.delete(shiftAssignments).where(eq(shiftAssignments.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
