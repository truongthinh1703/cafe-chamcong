import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';

export type UserRole = 'ADMIN' | 'MANAGER' | 'STAFF';

export interface SessionUser {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  role: UserRole;
  position: string;
}

export const SESSION_COOKIE_NAME = 'cafe_session';

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET?.trim() || 'cafe-chamcong-local-dev-secret-change-in-production-32chars';
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    employeeCode: user.employeeCode,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    position: user.position,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('14d')
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.id || !payload.role) return null;
    return {
      id: String(payload.id),
      employeeCode: String(payload.employeeCode || ''),
      fullName: String(payload.fullName || ''),
      phone: String(payload.phone || ''),
      role: String(payload.role) as UserRole,
      position: String(payload.position || ''),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(allowedRoles?: UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError(401, 'Vui lòng đăng nhập để tiếp tục.');
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new ApiError(403, 'Bạn không có quyền thực hiện thao tác này.');
  }
  return user;
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err && typeof err === 'object' && 'issues' in err) {
    const issues = (err as { issues: Array<{ message: string }> }).issues;
    return NextResponse.json(
      { error: issues[0]?.message || 'Dữ liệu đầu vào không hợp lệ.' },
      { status: 400 }
    );
  }
  console.error('[API Error]', err);
  const message =
    err instanceof Error ? err.message : 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.';
  return NextResponse.json({ error: message }, { status: 500 });
}
