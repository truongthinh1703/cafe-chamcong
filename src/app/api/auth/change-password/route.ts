import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, users } from '@/db';
import { handleApiError, hashPassword, requireAuth, verifyPassword } from '@/lib/auth';

const schema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự.'),
});

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const body = schema.parse(await req.json());
    const db = await getDb();

    const rows = await db.select().from(users).where(eq(users.id, session.id)).limit(1);
    const user = rows[0];
    if (!user) return NextResponse.json({ error: 'Không tìm thấy tài khoản.' }, { status: 404 });

    const ok = await verifyPassword(body.currentPassword, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: 'Mật khẩu hiện tại không đúng.' }, { status: 400 });
    }

    const passwordHash = await hashPassword(body.newPassword);
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, session.id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
