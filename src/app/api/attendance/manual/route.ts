import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { attendanceRecords, getDb, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { evaluateAttendance } from '@/lib/attendance-engine';
import { createNotification, logAudit } from '@/lib/audit';
import { extractAttendanceRules, getShopSettings } from '@/lib/settings';
import { parseVnDateTime } from '@/lib/time';

const manualSchema = z.object({
  recordId: z.string().optional(),
  userId: z.string().min(1),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  scheduledEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  isOvernight: z.boolean().default(false),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  checkOutNextDay: z.boolean().default(false),
  overrideStatus: z.enum(['AUTO', 'ABSENT', 'LEAVE_APPROVED']).default('AUTO'),
  reason: z.string().min(2, 'Vui lòng nhập lý do chấm công / chỉnh sửa thủ công.'),
});

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const body = manualSchema.parse(await req.json());
    const db = await getDb();
    const settings = await getShopSettings(db);
    const rules = extractAttendanceRules(settings);

    const targetUsers = await db.select().from(users).where(eq(users.id, body.userId)).limit(1);
    const targetUser = targetUsers[0];
    if (!targetUser) {
      return NextResponse.json({ error: 'Không tìm thấy nhân viên.' }, { status: 404 });
    }

    let existing = null;
    if (body.recordId) {
      const rows = await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.id, body.recordId))
        .limit(1);
      existing = rows[0] || null;
    }

    const checkInAt = body.checkInTime ? parseVnDateTime(body.workDate, body.checkInTime, 0) : null;
    let checkOutAt: Date | null = null;
    if (body.checkOutTime) {
      let nextDay = body.checkOutNextDay || body.isOvernight;
      if (!nextDay && body.checkInTime && body.checkOutTime <= body.checkInTime) {
        nextDay = true;
      }
      checkOutAt = parseVnDateTime(body.workDate, body.checkOutTime, nextDay ? 1 : 0);
    }

    const scheduledStart = body.scheduledStart ?? existing?.scheduledStart ?? null;
    const scheduledEnd = body.scheduledEnd ?? existing?.scheduledEnd ?? null;
    const isOvernight = body.isOvernight || existing?.isOvernight || false;

    let evalRes = evaluateAttendance({
      workDate: body.workDate,
      scheduledStart,
      scheduledEnd,
      isOvernight,
      checkInAt,
      checkOutAt,
      excusedLateMinutes: existing?.excusedLateMinutes ?? 0,
      excusedEarlyMinutes: existing?.excusedEarlyMinutes ?? 0,
      rules,
    });

    if (body.overrideStatus === 'ABSENT') {
      evalRes = { lateMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: 0, status: 'ABSENT' };
    } else if (body.overrideStatus === 'LEAVE_APPROVED') {
      evalRes = {
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        workedMinutes: 0,
        status: 'LEAVE_APPROVED',
      };
    }

    const now = new Date();
    if (existing) {
      await db
        .update(attendanceRecords)
        .set({
          scheduledStart,
          scheduledEnd,
          isOvernight,
          checkInAt,
          checkOutAt,
          checkInMethod: existing.checkInMethod || (checkInAt ? 'MANUAL' : null),
          checkOutMethod: checkOutAt ? existing.checkOutMethod || 'MANUAL' : null,
          lateMinutes: evalRes.lateMinutes,
          earlyLeaveMinutes: evalRes.earlyLeaveMinutes,
          workedMinutes: evalRes.workedMinutes,
          status: evalRes.status,
          note: `Thủ công (${actor.fullName}): ${body.reason}`,
          updatedAt: now,
        })
        .where(eq(attendanceRecords.id, existing.id));

      await logAudit(db, {
        actor,
        action: 'MANUAL_EDIT_ATTENDANCE',
        entityType: 'attendance_records',
        entityId: existing.id,
        summary: `Sửa công ngày ${body.workDate} của ${targetUser.fullName}: ${body.reason}`,
        oldValue: {
          checkInAt: existing.checkInAt,
          checkOutAt: existing.checkOutAt,
          status: existing.status,
          workedMinutes: existing.workedMinutes,
        },
        newValue: {
          checkInAt,
          checkOutAt,
          status: evalRes.status,
          workedMinutes: evalRes.workedMinutes,
        },
      });
    } else {
      const id = crypto.randomUUID();
      await db.insert(attendanceRecords).values({
        id,
        userId: body.userId,
        workDate: body.workDate,
        scheduledStart,
        scheduledEnd,
        isOvernight,
        checkInAt,
        checkOutAt,
        checkInMethod: checkInAt ? 'MANUAL' : null,
        checkOutMethod: checkOutAt ? 'MANUAL' : null,
        lateMinutes: evalRes.lateMinutes,
        earlyLeaveMinutes: evalRes.earlyLeaveMinutes,
        excusedLateMinutes: 0,
        excusedEarlyMinutes: 0,
        workedMinutes: evalRes.workedMinutes,
        status: evalRes.status,
        note: `Điểm danh thủ công (${actor.fullName}): ${body.reason}`,
      });

      await logAudit(db, {
        actor,
        action: 'MANUAL_CREATE_ATTENDANCE',
        entityType: 'attendance_records',
        entityId: id,
        summary: `Điểm danh thủ công ngày ${body.workDate} cho ${targetUser.fullName}: ${body.reason}`,
        newValue: { checkInAt, checkOutAt, status: evalRes.status },
      });
    }

    await createNotification(db, {
      userId: body.userId,
      title: 'Cập nhật chấm công thủ công',
      message: `${actor.fullName} đã cập nhật công ngày ${body.workDate} (${body.reason}).`,
      link: '/staff/payroll',
    });

    return NextResponse.json({ ok: true, evaluation: evalRes });
  } catch (err) {
    return handleApiError(err);
  }
}
