import { NextResponse } from 'next/server';
import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, users } from '@/db';
import {
  handleApiError,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  type UserRole,
} from '@/lib/auth';

const loginSchema = z.object({
  identifier: z.string().min(1, 'Vui lòng nhập số điện thoại hoặc mã nhân viên.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const identifier = body.identifier.trim();
    const db = await getDb();

    const rows = await db
      .select()
      .from(users)
      .where(or(eq(users.phone, identifier), eq(users.employeeCode, identifier.toUpperCase())))
      .limit(1);

    const user = rows[0];
    if (!user) {
      return NextResponse.json(
        { error: 'Sai số điện thoại / mã nhân viên hoặc mật khẩu.' },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: 'Tài khoản này đã ngừng hoạt động. Vui lòng liên hệ Quản lý.' },
        { status: 403 }
      );
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: 'Sai số điện thoại / mã nhân viên hoặc mật khẩu.' },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: user.id,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role as UserRole,
      position: user.position,
    };

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');
    const token = await signSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
