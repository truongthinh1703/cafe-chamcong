import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { allowanceTypes, getDb, userAllowances, users, wageHistory } from '@/db';
import { handleApiError, hashPassword, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { formatVnDate } from '@/lib/time';

const createStaffSchema = z.object({
  employeeCode: z.string().min(2).max(20).optional(),
  fullName: z.string().min(2, 'Vui lòng nhập họ tên nhân viên.'),
  phone: z.string().min(9, 'Số điện thoại không hợp lệ.').max(15),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự.').default('123456'),
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']).default('STAFF'),
  position: z.string().min(1).default('Phục vụ'),
  hourlyRate: z.number().int().min(0).default(25000),
  bankBin: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
  bankAccountNumber: z.string().nullable().optional(),
  bankAccountName: z.string().nullable().optional(),
  hiredAt: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(req.url);
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const db = await getDb();
    const allUsers = await db.select().from(users).orderBy(asc(users.employeeCode));

    // Non-ADMIN (STAFF & MANAGER) only receive safe operational fields (no wages/bank details)
    if (actor.role !== 'ADMIN') {
      return NextResponse.json({
        staff: allUsers
          .filter(
            (u) =>
              (actor.role === 'STAFF' || activeOnly ? u.isActive : true) && u.role !== 'ADMIN'
          )
          .map((u) => ({
            id: u.id,
            employeeCode: u.employeeCode,
            fullName: u.fullName,
            position: u.position,
            role: u.role,
            isActive: u.isActive,
          })),
      });
    }

    const [allWages, allUserAllows, allAllowTypes] = await Promise.all([
      db.select().from(wageHistory).orderBy(desc(wageHistory.effectiveFrom)),
      db.select().from(userAllowances).where(eq(userAllowances.isActive, true)),
      db.select().from(allowanceTypes),
    ]);

    const typeMap = new Map(allAllowTypes.map((t) => [t.id, t]));

    const staff = allUsers
      .filter((u) => (!activeOnly ? true : u.isActive))
      .map((u) => ({
        id: u.id,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        phone: u.phone,
        role: u.role,
        position: u.position,
        hourlyRate: u.hourlyRate,
        bankBin: u.bankBin,
        bankName: u.bankName,
        bankAccountNumber: u.bankAccountNumber,
        bankAccountName: u.bankAccountName,
        isActive: u.isActive,
        hiredAt: u.hiredAt,
        wageHistory: allWages.filter((w) => w.userId === u.id),
        allowances: allUserAllows
          .filter((a) => a.userId === u.id)
          .map((a) => ({
            ...a,
            allowanceName: typeMap.get(a.allowanceTypeId)?.name || 'Phụ cấp',
            calcType: typeMap.get(a.allowanceTypeId)?.calcType || 'PER_SHIFT',
          })),
      }));

    return NextResponse.json({ staff });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN']);
    const body = createStaffSchema.parse(await req.json());
    if (actor.role === 'MANAGER' && body.role === 'ADMIN') {
      return NextResponse.json({ error: 'Quản lý không thể tạo tài khoản Chủ quán.' }, { status: 403 });
    }

    const db = await getDb();
    const existing = await db.select({ id: users.id }).from(users);
    const code =
      body.employeeCode?.trim().toUpperCase() ||
      `NV${String(existing.length + 1).padStart(3, '0')}`;

    const id = crypto.randomUUID();
    const hiredAt = body.hiredAt || formatVnDate();
    const passwordHash = await hashPassword(body.password);

    await db.insert(users).values({
      id,
      employeeCode: code,
      fullName: body.fullName.trim(),
      phone: body.phone.trim(),
      passwordHash,
      role: body.role,
      position: body.position.trim(),
      hourlyRate: body.hourlyRate,
      bankBin: body.bankBin || null,
      bankName: body.bankName || null,
      bankAccountNumber: body.bankAccountNumber || null,
      bankAccountName: body.bankAccountName || null,
      isActive: true,
      hiredAt,
    });

    await db.insert(wageHistory).values({
      id: crypto.randomUUID(),
      userId: id,
      hourlyRate: body.hourlyRate,
      effectiveFrom: hiredAt,
      note: 'Mức lương khởi điểm',
      createdBy: actor.id,
    });

    await logAudit(db, {
      actor,
      action: 'CREATE_STAFF',
      entityType: 'users',
      entityId: id,
      summary: `Thêm nhân viên ${body.fullName} (${code}) - ${body.hourlyRate.toLocaleString('vi-VN')}đ/giờ`,
      newValue: { employeeCode: code, fullName: body.fullName, role: body.role, hourlyRate: body.hourlyRate },
    });

    return NextResponse.json({ id, employeeCode: code }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
