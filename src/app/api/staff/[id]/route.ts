import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, users, wageHistory } from '@/db';
import { handleApiError, hashPassword, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { formatVnDate } from '@/lib/time';

const updateStaffSchema = z.object({
  fullName: z.string().min(2).optional(),
  phone: z.string().min(9).max(15).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']).optional(),
  position: z.string().min(1).optional(),
  hourlyRate: z.number().int().min(0).optional(),
  wageEffectiveFrom: z.string().optional(),
  wageNote: z.string().optional(),
  bankBin: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
  bankAccountNumber: z.string().nullable().optional(),
  bankAccountName: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const body = updateStaffSchema.parse(await req.json());
    const db = await getDb();

    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên.' }, { status: 404 });
    }

    if (actor.role === 'MANAGER' && (existing.role === 'ADMIN' || body.role === 'ADMIN')) {
      return NextResponse.json({ error: 'Không có quyền sửa tài khoản Chủ quán.' }, { status: 403 });
    }

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (body.fullName !== undefined) updates.fullName = body.fullName.trim();
    if (body.phone !== undefined) updates.phone = body.phone.trim();
    if (body.role !== undefined) updates.role = body.role;
    if (body.position !== undefined) updates.position = body.position.trim();
    if (body.hourlyRate !== undefined) updates.hourlyRate = body.hourlyRate;
    if (body.bankBin !== undefined) updates.bankBin = body.bankBin;
    if (body.bankName !== undefined) updates.bankName = body.bankName;
    if (body.bankAccountNumber !== undefined) updates.bankAccountNumber = body.bankAccountNumber;
    if (body.bankAccountName !== undefined) updates.bankAccountName = body.bankAccountName;
    if (body.isActive !== undefined) updates.isActive = body.isActive;
    if (body.newPassword) {
      updates.passwordHash = await hashPassword(body.newPassword);
    }

    await db.update(users).set(updates).where(eq(users.id, id));

    if (body.hourlyRate !== undefined && body.hourlyRate !== existing.hourlyRate) {
      await db.insert(wageHistory).values({
        id: crypto.randomUUID(),
        userId: id,
        hourlyRate: body.hourlyRate,
        effectiveFrom: body.wageEffectiveFrom || formatVnDate(),
        note: body.wageNote || 'Điều chỉnh mức lương giờ',
        createdBy: actor.id,
      });
    }

    await logAudit(db, {
      actor,
      action: 'UPDATE_STAFF',
      entityType: 'users',
      entityId: id,
      summary: `Cập nhật thông tin nhân viên ${existing.fullName}`,
      oldValue: {
        hourlyRate: existing.hourlyRate,
        position: existing.position,
        isActive: existing.isActive,
      },
      newValue: {
        hourlyRate: body.hourlyRate ?? existing.hourlyRate,
        position: body.position ?? existing.position,
        isActive: body.isActive ?? existing.isActive,
      },
    });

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
    const actor = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    if (id === actor.id) {
      return NextResponse.json({ error: 'Không thể tự khóa tài khoản của chính mình.' }, { status: 400 });
    }
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!rows[0]) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên.' }, { status: 404 });
    }

    await db
      .update(users)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(users.id, id));

    await logAudit(db, {
      actor,
      action: 'DEACTIVATE_STAFF',
      entityType: 'users',
      entityId: id,
      summary: `Cho nghỉ việc (soft-delete) nhân viên ${rows[0].fullName}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
