import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { attendanceRecords, getDb, requests, shiftAssignments } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { calculateDistanceMeters, evaluateAttendance, getScheduledWindow } from '@/lib/attendance-engine';
import { notifyManagers, sendTelegramAlert } from '@/lib/audit';
import { verifyKioskInput } from '@/lib/qr';
import { extractAttendanceRules, getShopSettings } from '@/lib/settings';
import { saveSelfieImage } from '@/lib/storage';
import { formatVnDate, formatVnTime } from '@/lib/time';
import { syncMissingCheckouts } from '@/lib/payroll-service';

const punchSchema = z.object({
  action: z.enum(['CHECK_IN', 'CHECK_OUT']),
  qrInput: z.string().min(1, 'Vui lòng quét mã QR hoặc nhập mã 6 số tại quầy.'),
  selfieDataUrl: z.string().optional(),
  shiftAssignmentId: z.string().optional(),
  gpsLat: z.number().nullable().optional(),
  gpsLng: z.number().nullable().optional(),
  idempotencyKey: z.string().max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = punchSchema.parse(await req.json());
    const db = await getDb();
    await syncMissingCheckouts(db);

    const settings = await getShopSettings(db);
    const rules = extractAttendanceRules(settings);
    const now = new Date();
    const today = formatVnDate(now);

    // 1. Idempotency protection (anti double-tap)
    if (body.idempotencyKey) {
      const dup = await db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.userId, user.id),
            eq(attendanceRecords.idempotencyKey, body.idempotencyKey)
          )
        )
        .limit(1);
      if (dup[0]) {
        return NextResponse.json({ record: dup[0], deduplicated: true });
      }
    }

    // 2. Verify Dynamic QR or 6-digit Kiosk code
    const qrCheck = verifyKioskInput(
      settings.kioskSecret,
      body.qrInput,
      now.getTime(),
      settings.qrStepSeconds,
      1
    );
    if (!qrCheck.valid) {
      return NextResponse.json({ error: qrCheck.reason || 'Mã QR không hợp lệ.' }, { status: 400 });
    }

    // 3. Optional GPS check
    let distanceM: number | null = null;
    let gpsFlag = false;
    if (settings.enableGpsCheck && settings.gpsLat != null && settings.gpsLng != null) {
      if (body.gpsLat == null || body.gpsLng == null) {
        if (settings.gpsStrictMode) {
          return NextResponse.json(
            { error: 'Quán đang bật kiểm tra GPS. Vui lòng bật vị trí trên điện thoại rồi thử lại.' },
            { status: 400 }
          );
        }
        gpsFlag = true;
      } else {
        distanceM = calculateDistanceMeters(
          body.gpsLat,
          body.gpsLng,
          settings.gpsLat,
          settings.gpsLng
        );
        if (distanceM > settings.gpsRadiusMeters) {
          if (settings.gpsStrictMode) {
            return NextResponse.json(
              {
                error: `Bạn đang cách quán ${distanceM}m (vượt bán kính ${settings.gpsRadiusMeters}m).`,
              },
              { status: 400 }
            );
          }
          gpsFlag = true;
        }
      }
    }

    // 4. Selfie upload if required or provided
    let selfieUrl: string | null = null;
    if (settings.requireSelfie && !body.selfieDataUrl) {
      return NextResponse.json(
        { error: 'Vui lòng chụp ảnh Selfie xác thực trước khi chấm công.' },
        { status: 400 }
      );
    }
    if (body.selfieDataUrl) {
      selfieUrl = await saveSelfieImage(body.selfieDataUrl);
    }

    // 5A. CHECK-IN FLOW
    if (body.action === 'CHECK_IN') {
      const openRows = await db
        .select()
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.userId, user.id), eq(attendanceRecords.status, 'WORKING')))
        .limit(1);

      if (openRows[0]) {
        return NextResponse.json(
          { error: 'Bạn đang có một ca chưa chấm công ra. Hãy chấm công ra trước.' },
          { status: 409 }
        );
      }

      // Match today's shift assignment
      const todayShifts = await db
        .select()
        .from(shiftAssignments)
        .where(
          and(
            eq(shiftAssignments.userId, user.id),
            eq(shiftAssignments.workDate, today),
            eq(shiftAssignments.isPublished, true)
          )
        );

      const todayAtts = await db
        .select()
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.userId, user.id), eq(attendanceRecords.workDate, today)));
      const usedShiftIds = new Set(todayAtts.map((a) => a.shiftAssignmentId).filter(Boolean));

      const unusedShifts = todayShifts.filter((s) => !usedShiftIds.has(s.id));
      let matchedShift = body.shiftAssignmentId
        ? todayShifts.find((s) => s.id === body.shiftAssignmentId)
        : unusedShifts.find((s) => {
            const win = getScheduledWindow(today, s.startTime, s.endTime, s.isOvernight);
            return win ? now.getTime() < win.endDt.getTime() : true;
          });

      // Check approved LATE excuse request for today
      const approvedLateReqs = await db
        .select()
        .from(requests)
        .where(
          and(
            eq(requests.userId, user.id),
            eq(requests.workDate, today),
            eq(requests.type, 'LATE_EARLY'),
            eq(requests.subType, 'LATE'),
            eq(requests.status, 'APPROVED')
          )
        );
      const excusedLateMinutes = approvedLateReqs.reduce(
        (sum, r) => sum + (r.requestedMinutes || 0),
        0
      );

      const evalRes = evaluateAttendance({
        workDate: today,
        scheduledStart: matchedShift?.startTime ?? null,
        scheduledEnd: matchedShift?.endTime ?? null,
        isOvernight: matchedShift?.isOvernight ?? false,
        checkInAt: now,
        checkOutAt: null,
        excusedLateMinutes,
        rules,
        now,
      });

      const id = crypto.randomUUID();
      const newRecord = {
        id,
        userId: user.id,
        shiftAssignmentId: matchedShift?.id ?? null,
        workDate: today,
        scheduledStart: matchedShift?.startTime ?? null,
        scheduledEnd: matchedShift?.endTime ?? null,
        isOvernight: matchedShift?.isOvernight ?? false,
        checkInAt: now,
        checkOutAt: null,
        checkInMethod: 'QR_SELFIE',
        checkOutMethod: null,
        checkInSelfieUrl: selfieUrl,
        checkOutSelfieUrl: null,
        checkInGpsLat: body.gpsLat ?? null,
        checkInGpsLng: body.gpsLng ?? null,
        checkInDistanceM: distanceM,
        gpsFlag,
        lateMinutes: evalRes.lateMinutes,
        earlyLeaveMinutes: 0,
        excusedLateMinutes,
        excusedEarlyMinutes: 0,
        workedMinutes: 0,
        status: 'WORKING',
        note: matchedShift ? `Ca: ${matchedShift.shiftName}` : 'Chấm công ngoài lịch',
        idempotencyKey: body.idempotencyKey || null,
      };

      await db.insert(attendanceRecords).values(newRecord);

      const billableLate = Math.max(0, evalRes.lateMinutes - excusedLateMinutes);
      if (billableLate > rules.lateGraceMinutes || gpsFlag) {
        const alertParts = [];
        if (billableLate > rules.lateGraceMinutes) alertParts.push(`đi muộn ${billableLate} phút`);
        if (gpsFlag) alertParts.push(`cảnh báo GPS (${distanceM ?? '?'}m)`);
        const msg = `${user.fullName} vào ca lúc ${formatVnTime(now)} (${alertParts.join(', ')}).`;
        await notifyManagers(db, {
          title: 'Cảnh báo chấm công vào ca',
          message: msg,
          link: '/admin/attendance',
        });
        void sendTelegramAlert(
          settings.telegramBotToken,
          settings.telegramChatId,
          `⏰ <b>Chấm công cảnh báo</b>\n${msg}`
        );
      }

      return NextResponse.json({
        record: newRecord,
        message: `Chấm công VÀO thành công lúc ${formatVnTime(now)}!`,
      });
    }

    // 5B. CHECK-OUT FLOW
    const openRows = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, user.id), eq(attendanceRecords.status, 'WORKING')))
      .orderBy(desc(attendanceRecords.checkInAt))
      .limit(1);

    const openRec = openRows[0];
    if (!openRec) {
      return NextResponse.json(
        { error: 'Không tìm thấy ca đang làm việc để chấm công ra.' },
        { status: 404 }
      );
    }

    const approvedEarlyReqs = await db
      .select()
      .from(requests)
      .where(
        and(
          eq(requests.userId, user.id),
          eq(requests.workDate, openRec.workDate),
          eq(requests.type, 'LATE_EARLY'),
          eq(requests.subType, 'EARLY'),
          eq(requests.status, 'APPROVED')
        )
      );
    const excusedEarlyMinutes = approvedEarlyReqs.reduce(
      (sum, r) => sum + (r.requestedMinutes || 0),
      0
    );

    const evalRes = evaluateAttendance({
      workDate: openRec.workDate,
      scheduledStart: openRec.scheduledStart,
      scheduledEnd: openRec.scheduledEnd,
      isOvernight: openRec.isOvernight,
      checkInAt: openRec.checkInAt,
      checkOutAt: now,
      excusedLateMinutes: openRec.excusedLateMinutes,
      excusedEarlyMinutes,
      rules,
      now,
    });

    await db
      .update(attendanceRecords)
      .set({
        checkOutAt: now,
        checkOutMethod: 'QR_SELFIE',
        checkOutSelfieUrl: selfieUrl,
        lateMinutes: evalRes.lateMinutes,
        earlyLeaveMinutes: evalRes.earlyLeaveMinutes,
        excusedEarlyMinutes,
        workedMinutes: evalRes.workedMinutes,
        status: evalRes.status,
        idempotencyKey: body.idempotencyKey || openRec.idempotencyKey,
        updatedAt: now,
      })
      .where(eq(attendanceRecords.id, openRec.id));

    return NextResponse.json({
      record: { ...openRec, checkOutAt: now, ...evalRes },
      message: `Chấm công RA thành công lúc ${formatVnTime(now)}! Tổng công ca này: ${Math.floor(
        evalRes.workedMinutes / 60
      )}h${String(evalRes.workedMinutes % 60).padStart(2, '0')}p.`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
