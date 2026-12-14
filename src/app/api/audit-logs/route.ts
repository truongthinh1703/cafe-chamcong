import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { auditLogs, getDb } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function GET() {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const db = await getDb();
    const logs = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
