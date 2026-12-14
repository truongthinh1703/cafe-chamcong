import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, requests, shiftAssignments, users } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { createNotification, notifyManagers, sendTelegramAlert } from '@/lib/audit';
import { getShopSettings } from '@/lib/settings';

const createSchema = z.object({
  type: z.enum(['LEAVE', 'LATE_EARLY', 'SHIFT_SWAP', 'ATTENDANCE_FIX']),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shiftAssignmentId: z.string().nullable().optional(),
  attendanceRecordId: z.string().nullable().optional(),
  leavePaid: z.boolean().default(false),
  subType: z.enum(['LATE', 'EARLY']).nullable().optional(),
  requestedMinutes: z.number().int().min(1).max(240).nullable().optional(),
  targetUserId: z.string().nullable().optional(),
  proposedCheckIn: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  proposedCheckOut: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  reason: z.string().min(2, 'Vui lòng nhập lý do rõ ràng.'),
});

const TYPE_LABELS: Record<string, string> = {
  LEAVE: 'Đơn xin nghỉ',
  LATE_EARLY: 'Đơn xin đi muộn / về sớm',
  SHIFT_SWAP: 'Đơn đổi / nhường ca',
  ATTENDANCE_FIX: 'Đơn giải trình chấm công',
};

export async function GET(req: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get('status');
    const db = await getDb();

    const [allUsers, rawRequests, allShifts] = await Promise.all([
      db
        .select({
          id: users.id,
          fullName: users.fullName,
          employeeCode: users.employeeCode,
          position: users.position,
        })
        .from(users),
      actor.role === 'STAFF'
        ? db
            .select()
            .from(requests)
            .where(or(eq(requests.userId, actor.id), eq(requests.targetUserId, actor.id)))
            .orderBy(desc(requests.createdAt))
        : db.select().from(requests).orderBy(desc(requests.createdAt)),
      db.select().from(shiftAssignments),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const shiftMap = new Map(allShifts.map((s) => [s.id, s]));

    const enriched = rawRequests
      .filter((r) => (!statusFilter || statusFilter === 'ALL' ? true : r.status === statusFilter))
      .map((r) => ({
        ...r,
        user: userMap.get(r.userId) || null,
        targetUser: r.targetUserId ? userMap.get(r.targetUserId) || null : null,
        reviewer: r.reviewedBy ? userMap.get(r.reviewedBy) || null : null,
        shift: r.shiftAssignmentId ? shiftMap.get(r.shiftAssignmentId) || null : null,
      }));

    return NextResponse.json({ requests: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = createSchema.parse(await req.json());
    const db = await getDb();
    const settings = await getShopSettings(db);

    if (body.type === 'LATE_EARLY' && (!body.subType || !body.requestedMinutes)) {
      return NextResponse.json(
        { error: 'Vui lòng chọn Đi muộn/Về sớm và nhập số phút xin.' },
        { status: 400 }
      );
    }
    if (body.type === 'SHIFT_SWAP' && (!body.shiftAssignmentId || !body.targetUserId)) {
      return NextResponse.json(
        { error: 'Vui lòng chọn ca muốn đổi và đồng nghiệp nhận ca.' },
        { status: 400 }
      );
    }
    if (body.type === 'ATTENDANCE_FIX' && !body.proposedCheckIn && !body.proposedCheckOut) {
      return NextResponse.json(
        { error: 'Vui lòng nhập giờ vào hoặc giờ ra đề xuất.' },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    await db.insert(requests).values({
      id,
      userId: user.id,
      type: body.type,
      workDate: body.workDate,
      shiftAssignmentId: body.shiftAssignmentId || null,
      attendanceRecordId: body.attendanceRecordId || null,
      leavePaid: body.leavePaid,
      subType: body.subType || null,
      requestedMinutes: body.requestedMinutes || null,
      targetUserId: body.targetUserId || null,
      targetAccepted: false,
      proposedCheckIn: body.proposedCheckIn || null,
      proposedCheckOut: body.proposedCheckOut || null,
      reason: body.reason.trim(),
      status: 'PENDING',
    });

    const label = TYPE_LABELS[body.type] || 'Đơn mới';
    if (body.type === 'SHIFT_SWAP' && body.targetUserId) {
      await createNotification(db, {
        userId: body.targetUserId,
        title: 'Lời mời đổi / nhận ca',
        message: `${user.fullName} muốn nhường ca ngày ${body.workDate} cho bạn (${body.reason}).`,
        link: '/staff/requests',
      });
    }

    await notifyManagers(db, {
      title: `${label} chờ duyệt`,
      message: `${user.fullName} gửi ${label.toLowerCase()} ngày ${body.workDate}: ${body.reason}`,
      link: '/admin/requests',
    });
    void sendTelegramAlert(
      settings.telegramBotToken,
      settings.telegramChatId,
      `📝 <b>${label}</b>\nNV: ${user.fullName}\nNgày: ${body.workDate}\nLý do: ${body.reason}`
    );

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
