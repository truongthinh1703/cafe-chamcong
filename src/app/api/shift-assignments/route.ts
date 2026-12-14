import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { z } from 'zod';
import {
  getDb,
  shiftAssignments,
  shiftAvailabilities,
  shiftTemplates,
  users,
} from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { createNotification, logAudit } from '@/lib/audit';
import { addDaysToDateStr, getWeekRange, isTimeRangeOverlapping } from '@/lib/time';

const createAssignmentSchema = z.object({
  action: z.literal('CREATE').optional(),
  userId: z.string().min(1),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shiftTemplateId: z.string().nullable().optional(),
  shiftName: z.string().min(1).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  isOvernight: z.boolean().optional(),
  isPublished: z.boolean().default(true),
  note: z.string().optional(),
});

const copyWeekSchema = z.object({
  action: z.literal('COPY_PREVIOUS_WEEK'),
  targetWeekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const publishWeekSchema = z.object({
  action: z.literal('PUBLISH_WEEK'),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const weekDate = searchParams.get('weekDate') || undefined;
    const { weekStart, weekEnd, days } = getWeekRange(weekDate);
    const db = await getDb();

    const assignments = await db
      .select()
      .from(shiftAssignments)
      .where(
        and(
          gte(shiftAssignments.workDate, weekStart),
          lte(shiftAssignments.workDate, weekEnd),
          ...(user.role === 'STAFF'
            ? [eq(shiftAssignments.userId, user.id), eq(shiftAssignments.isPublished, true)]
            : [])
        )
      )
      .orderBy(asc(shiftAssignments.workDate), asc(shiftAssignments.startTime));

    if (user.role === 'STAFF') {
      return NextResponse.json({ weekStart, weekEnd, days, assignments });
    }

    const [staff, templates, availabilities] = await Promise.all([
      db
        .select({
          id: users.id,
          employeeCode: users.employeeCode,
          fullName: users.fullName,
          position: users.position,
          role: users.role,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.isActive, true))
        .orderBy(asc(users.employeeCode)),
      db
        .select()
        .from(shiftTemplates)
        .where(eq(shiftTemplates.isActive, true))
        .orderBy(asc(shiftTemplates.startTime)),
      db
        .select()
        .from(shiftAvailabilities)
        .where(
          and(
            gte(shiftAvailabilities.workDate, weekStart),
            lte(shiftAvailabilities.workDate, weekEnd)
          )
        ),
    ]);

    return NextResponse.json({
      weekStart,
      weekEnd,
      days,
      staff: staff.filter((s) => s.role !== 'ADMIN'),
      templates,
      assignments,
      availabilities,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const raw = await req.json();
    const db = await getDb();

    if (raw.action === 'COPY_PREVIOUS_WEEK') {
      const body = copyWeekSchema.parse(raw);
      const { weekStart } = getWeekRange(body.targetWeekStart);
      const prevStart = addDaysToDateStr(weekStart, -7);
      const prevEnd = addDaysToDateStr(weekStart, -1);

      const prevAssignments = await db
        .select()
        .from(shiftAssignments)
        .where(
          and(
            gte(shiftAssignments.workDate, prevStart),
            lte(shiftAssignments.workDate, prevEnd)
          )
        );

      const targetEnd = addDaysToDateStr(weekStart, 6);
      const existingTarget = await db
        .select()
        .from(shiftAssignments)
        .where(
          and(
            gte(shiftAssignments.workDate, weekStart),
            lte(shiftAssignments.workDate, targetEnd)
          )
        );

      let copied = 0;
      for (const p of prevAssignments) {
        const newDate = addDaysToDateStr(p.workDate, 7);
        const dup = existingTarget.some(
          (e) =>
            e.userId === p.userId &&
            e.workDate === newDate &&
            isTimeRangeOverlapping(
              e.startTime,
              e.endTime,
              e.isOvernight,
              p.startTime,
              p.endTime,
              p.isOvernight
            )
        );
        if (dup) continue;
        await db.insert(shiftAssignments).values({
          id: crypto.randomUUID(),
          userId: p.userId,
          shiftTemplateId: p.shiftTemplateId,
          workDate: newDate,
          shiftName: p.shiftName,
          startTime: p.startTime,
          endTime: p.endTime,
          isOvernight: p.isOvernight,
          isPublished: false,
          note: p.note,
          createdBy: actor.id,
        });
        copied += 1;
      }

      await logAudit(db, {
        actor,
        action: 'COPY_SCHEDULE_WEEK',
        entityType: 'shift_assignments',
        summary: `Sao chép ${copied} ca từ tuần ${prevStart} sang tuần ${weekStart}`,
      });

      return NextResponse.json({ copied });
    }

    if (raw.action === 'PUBLISH_WEEK') {
      const body = publishWeekSchema.parse(raw);
      const { weekStart, weekEnd } = getWeekRange(body.weekStart);

      const rows = await db
        .select()
        .from(shiftAssignments)
        .where(
          and(
            gte(shiftAssignments.workDate, weekStart),
            lte(shiftAssignments.workDate, weekEnd)
          )
        );

      await db
        .update(shiftAssignments)
        .set({ isPublished: true, updatedAt: new Date() })
        .where(
          and(
            gte(shiftAssignments.workDate, weekStart),
            lte(shiftAssignments.workDate, weekEnd)
          )
        );

      const uniqueUsers = Array.from(new Set(rows.map((r) => r.userId)));
      for (const uid of uniqueUsers) {
        await createNotification(db, {
          userId: uid,
          title: 'Lịch làm việc mới đã công bố',
          message: `Lịch làm tuần ${weekStart} – ${weekEnd} đã có. Hãy kiểm tra ca làm của bạn.`,
          link: '/staff/schedule',
        });
      }

      await logAudit(db, {
        actor,
        action: 'PUBLISH_SCHEDULE_WEEK',
        entityType: 'shift_assignments',
        summary: `Công bố lịch làm việc tuần ${weekStart} – ${weekEnd} (${rows.length} ca)`,
      });

      return NextResponse.json({ publishedCount: rows.length });
    }

    // Default: Create single shift assignment
    const body = createAssignmentSchema.parse(raw);
    let shiftName = body.shiftName || '';
    let startTime = body.startTime || '';
    let endTime = body.endTime || '';
    let isOvernight = body.isOvernight || false;

    if (body.shiftTemplateId) {
      const tRows = await db
        .select()
        .from(shiftTemplates)
        .where(eq(shiftTemplates.id, body.shiftTemplateId))
        .limit(1);
      const tpl = tRows[0];
      if (!tpl) {
        return NextResponse.json({ error: 'Không tìm thấy mẫu ca.' }, { status: 404 });
      }
      shiftName = shiftName || tpl.name;
      startTime = startTime || tpl.startTime;
      endTime = endTime || tpl.endTime;
      isOvernight = body.isOvernight ?? tpl.isOvernight;
    }

    if (!shiftName || !startTime || !endTime) {
      return NextResponse.json({ error: 'Vui lòng chọn mẫu ca hoặc nhập giờ ca.' }, { status: 400 });
    }

    // Check overlapping shifts for this employee on the same workDate
    const sameDay = await db
      .select()
      .from(shiftAssignments)
      .where(
        and(
          eq(shiftAssignments.userId, body.userId),
          eq(shiftAssignments.workDate, body.workDate)
        )
      );

    for (const ex of sameDay) {
      if (
        isTimeRangeOverlapping(
          ex.startTime,
          ex.endTime,
          ex.isOvernight,
          startTime,
          endTime,
          isOvernight
        )
      ) {
        return NextResponse.json(
          { error: `Trùng giờ với ${ex.shiftName} (${ex.startTime}-${ex.endTime}) cùng ngày.` },
          { status: 409 }
        );
      }
    }

    const id = crypto.randomUUID();
    await db.insert(shiftAssignments).values({
      id,
      userId: body.userId,
      shiftTemplateId: body.shiftTemplateId || null,
      workDate: body.workDate,
      shiftName,
      startTime,
      endTime,
      isOvernight,
      isPublished: body.isPublished,
      note: body.note || null,
      createdBy: actor.id,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
