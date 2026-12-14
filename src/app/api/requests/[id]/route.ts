import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { attendanceRecords, getDb, requests, shiftAssignments } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { evaluateAttendance } from '@/lib/attendance-engine';
import { createNotification, logAudit, notifyManagers } from '@/lib/audit';
import { extractAttendanceRules, getShopSettings } from '@/lib/settings';
import { parseVnDateTime } from '@/lib/time';

const patchSchema = z.object({
  action: z.enum(['ACCEPT_SWAP', 'APPROVE', 'REJECT']),
  reviewNote: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());
    const db = await getDb();

    const rows = await db.select().from(requests).where(eq(requests.id, id)).limit(1);
    const requestRow = rows[0];
    if (!requestRow) {
      return NextResponse.json({ error: 'Không tìm thấy đơn từ.' }, { status: 404 });
    }

    // Coworker accepting shift swap
    if (body.action === 'ACCEPT_SWAP') {
      if (requestRow.type !== 'SHIFT_SWAP' || requestRow.targetUserId !== actor.id) {
        return NextResponse.json({ error: 'Bạn không phải người được mời nhận ca này.' }, { status: 403 });
      }
      await db
        .update(requests)
        .set({ targetAccepted: true })
        .where(eq(requests.id, id));
      await notifyManagers(db, {
        title: 'Đồng nghiệp đã đồng ý đổi ca',
        message: `${actor.fullName} đã đồng ý nhận ca ngày ${requestRow.workDate}. Chờ Quản lý duyệt.`,
        link: '/admin/requests',
      });
      return NextResponse.json({ ok: true });
    }

    // Manager / Admin Approve or Reject
    if (actor.role !== 'ADMIN' && actor.role !== 'MANAGER') {
      return NextResponse.json({ error: 'Chỉ Quản lý hoặc Chủ quán mới có quyền duyệt đơn.' }, { status: 403 });
    }
    if (requestRow.status !== 'PENDING') {
      return NextResponse.json({ error: 'Đơn này đã được xử lý trước đó.' }, { status: 400 });
    }

    const now = new Date();
    const nextStatus = body.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    await db
      .update(requests)
      .set({
        status: nextStatus,
        reviewedBy: actor.id,
        reviewedAt: now,
        reviewNote: body.reviewNote?.trim() || null,
      })
      .where(eq(requests.id, id));

    // Sync side-effects automatically when APPROVED
    if (nextStatus === 'APPROVED') {
      const settings = await getShopSettings(db);
      const rules = extractAttendanceRules(settings);

      if (requestRow.type === 'LEAVE') {
        const existingAtt = await db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.userId, requestRow.userId),
              eq(attendanceRecords.workDate, requestRow.workDate)
            )
          )
          .limit(1);

        if (existingAtt[0]) {
          await db
            .update(attendanceRecords)
            .set({
              status: 'LEAVE_APPROVED',
              workedMinutes: 0,
              note: `Nghỉ có phép (${requestRow.reason})`,
              updatedAt: now,
            })
            .where(eq(attendanceRecords.id, existingAtt[0].id));
        } else {
          await db.insert(attendanceRecords).values({
            id: crypto.randomUUID(),
            userId: requestRow.userId,
            workDate: requestRow.workDate,
            status: 'LEAVE_APPROVED',
            workedMinutes: 0,
            note: `Nghỉ có phép (${requestRow.reason})`,
          });
        }
      } else if (requestRow.type === 'LATE_EARLY' && requestRow.requestedMinutes) {
        const dayAtts = await db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.userId, requestRow.userId),
              eq(attendanceRecords.workDate, requestRow.workDate)
            )
          );
        for (const att of dayAtts) {
          const excusedLate =
            requestRow.subType === 'LATE'
              ? att.excusedLateMinutes + requestRow.requestedMinutes
              : att.excusedLateMinutes;
          const excusedEarly =
            requestRow.subType === 'EARLY'
              ? att.excusedEarlyMinutes + requestRow.requestedMinutes
              : att.excusedEarlyMinutes;

          const evalRes = evaluateAttendance({
            workDate: att.workDate,
            scheduledStart: att.scheduledStart,
            scheduledEnd: att.scheduledEnd,
            isOvernight: att.isOvernight,
            checkInAt: att.checkInAt,
            checkOutAt: att.checkOutAt,
            excusedLateMinutes: excusedLate,
            excusedEarlyMinutes: excusedEarly,
            rules,
          });

          await db
            .update(attendanceRecords)
            .set({
              excusedLateMinutes: excusedLate,
              excusedEarlyMinutes: excusedEarly,
              status: att.checkOutAt ? evalRes.status : att.status,
              updatedAt: now,
            })
            .where(eq(attendanceRecords.id, att.id));
        }
      } else if (
        requestRow.type === 'SHIFT_SWAP' &&
        requestRow.shiftAssignmentId &&
        requestRow.targetUserId
      ) {
        await db
          .update(shiftAssignments)
          .set({
            userId: requestRow.targetUserId,
            note: `Đổi ca từ đơn #${requestRow.id.slice(0, 6)}`,
            updatedAt: now,
          })
          .where(eq(shiftAssignments.id, requestRow.shiftAssignmentId));

        await createNotification(db, {
          userId: requestRow.targetUserId,
          title: 'Đơn đổi ca đã được duyệt',
          message: `Quản lý đã duyệt chuyển ca ngày ${requestRow.workDate} sang lịch của bạn.`,
          link: '/staff/schedule',
        });
      } else if (requestRow.type === 'ATTENDANCE_FIX') {
        let targetAtt = null;
        if (requestRow.attendanceRecordId) {
          const found = await db
            .select()
            .from(attendanceRecords)
            .where(eq(attendanceRecords.id, requestRow.attendanceRecordId))
            .limit(1);
          targetAtt = found[0] || null;
        }
        if (!targetAtt) {
          const found = await db
            .select()
            .from(attendanceRecords)
            .where(
              and(
                eq(attendanceRecords.userId, requestRow.userId),
                eq(attendanceRecords.workDate, requestRow.workDate)
              )
            )
            .limit(1);
          targetAtt = found[0] || null;
        }

        const newCheckIn = requestRow.proposedCheckIn
          ? parseVnDateTime(requestRow.workDate, requestRow.proposedCheckIn, 0)
          : targetAtt?.checkInAt ?? null;

        let newCheckOut = targetAtt?.checkOutAt ?? null;
        if (requestRow.proposedCheckOut) {
          let nextDay = targetAtt?.isOvernight || false;
          if (!nextDay && requestRow.proposedCheckIn && requestRow.proposedCheckOut <= requestRow.proposedCheckIn) {
            nextDay = true;
          }
          newCheckOut = parseVnDateTime(
            requestRow.workDate,
            requestRow.proposedCheckOut,
            nextDay ? 1 : 0
          );
        }

        const evalRes = evaluateAttendance({
          workDate: requestRow.workDate,
          scheduledStart: targetAtt?.scheduledStart ?? null,
          scheduledEnd: targetAtt?.scheduledEnd ?? null,
          isOvernight: targetAtt?.isOvernight ?? false,
          checkInAt: newCheckIn,
          checkOutAt: newCheckOut,
          excusedLateMinutes: targetAtt?.excusedLateMinutes ?? 0,
          excusedEarlyMinutes: targetAtt?.excusedEarlyMinutes ?? 0,
          rules,
        });

        if (targetAtt) {
          await db
            .update(attendanceRecords)
            .set({
              checkInAt: newCheckIn,
              checkOutAt: newCheckOut,
              checkOutMethod: targetAtt.checkOutMethod || 'MANUAL',
              lateMinutes: evalRes.lateMinutes,
              earlyLeaveMinutes: evalRes.earlyLeaveMinutes,
              workedMinutes: evalRes.workedMinutes,
              status: evalRes.status,
              note: `Giải trình đã duyệt (${requestRow.reason})`,
              updatedAt: now,
            })
            .where(eq(attendanceRecords.id, targetAtt.id));
        } else if (newCheckIn) {
          await db.insert(attendanceRecords).values({
            id: crypto.randomUUID(),
            userId: requestRow.userId,
            workDate: requestRow.workDate,
            checkInAt: newCheckIn,
            checkOutAt: newCheckOut,
            checkInMethod: 'MANUAL',
            checkOutMethod: newCheckOut ? 'MANUAL' : null,
            lateMinutes: evalRes.lateMinutes,
            earlyLeaveMinutes: evalRes.earlyLeaveMinutes,
            workedMinutes: evalRes.workedMinutes,
            status: evalRes.status,
            note: `Bổ sung công từ đơn giải trình (${requestRow.reason})`,
          });
        }
      }
    }

    await createNotification(db, {
      userId: requestRow.userId,
      title: nextStatus === 'APPROVED' ? 'Đơn từ đã được duyệt' : 'Đơn từ bị từ chối',
      message: `Đơn ngày ${requestRow.workDate} của bạn đã ${
        nextStatus === 'APPROVED' ? 'được duyệt' : 'bị từ chối'
      }${body.reviewNote ? `: ${body.reviewNote}` : '.'}`,
      link: '/staff/requests',
    });

    await logAudit(db, {
      actor,
      action: nextStatus === 'APPROVED' ? 'APPROVE_REQUEST' : 'REJECT_REQUEST',
      entityType: 'requests',
      entityId: id,
      summary: `${nextStatus === 'APPROVED' ? 'Duyệt' : 'Từ chối'} đơn ${requestRow.type} ngày ${
        requestRow.workDate
      }`,
      newValue: { status: nextStatus, reviewNote: body.reviewNote },
    });

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    return handleApiError(err);
  }
}
