import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, payrollAdjustments, payrollPeriods } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const db = await getDb();

    const rows = await db
      .select()
      .from(payrollAdjustments)
      .where(eq(payrollAdjustments.id, id))
      .limit(1);
    if (!rows[0]) {
      return NextResponse.json({ error: 'Không tìm thấy khoản điều chỉnh.' }, { status: 404 });
    }

    const period = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.month, rows[0].month))
      .limit(1);
    if (period[0] && (period[0].status === 'APPROVED' || period[0].status === 'PAID')) {
      return NextResponse.json({ error: 'Kỳ lương đã chốt, không thể xóa.' }, { status: 400 });
    }

    await db.delete(payrollAdjustments).where(eq(payrollAdjustments.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
