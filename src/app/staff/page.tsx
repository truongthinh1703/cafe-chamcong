'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  QrCode,
  LogOut,
  Clock,
  Wallet,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CheckInModal } from '@/components/attendance/CheckInModal';
import {
  formatMinutesToHours,
  formatVnFullDate,
  formatVnTime,
  formatVnd,
} from '@/lib/time';

interface TodayShift {
  id: string;
  shiftName: string;
  startTime: string;
  endTime: string;
}

interface AttendanceRec {
  id: string;
  workDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workedMinutes: number;
  status: string;
  note: string | null;
}

interface TodayPayload {
  today: string;
  month: string;
  requireSelfie: boolean;
  enableGpsCheck: boolean;
  todayShifts: TodayShift[];
  activeRecord: AttendanceRec | null;
  recentRecords: AttendanceRec[];
  monthEstimate: {
    totalShifts: number;
    totalWorkedMinutes: number;
    netPay: number;
    lateCount: number;
    onTimeRate: number;
    attendanceGrade: string;
  } | null;
}

export default function StaffHomePage() {
  const [data, setData] = useState<TodayPayload | null>(null);
  const [staffName, setStaffName] = useState('Nhân viên');
  const [clock, setClock] = useState('--:--');
  const [punchModal, setPunchModal] = useState<'CHECK_IN' | 'CHECK_OUT' | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<string | undefined>(undefined);

  const loadData = useCallback(async () => {
    const [todayRes, meRes] = await Promise.all([
      fetch('/api/attendance/today', { cache: 'no-store' }),
      fetch('/api/auth/me'),
    ]);
    if (todayRes.ok) setData(await todayRes.json());
    if (meRes.ok) {
      const m = await meRes.json();
      if (m.user?.fullName) setStaffName(m.user.fullName);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Date().toLocaleTimeString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    };
    updateClock();
    const t = setInterval(updateClock, 15000);
    return () => clearInterval(t);
  }, []);

  const activeRec = data?.activeRecord;
  const hasMissingCheckout = data?.recentRecords.some((r) => r.status === 'MISSING_CHECKOUT');

  return (
    <div className="space-y-4">
      {hasMissingCheckout && (
        <Link
          href="/staff/requests"
          className="flex items-start gap-2.5 rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong>Bạn có ca bị Quên Check-out!</strong> Chạm vào đây để gửi đơn giải trình giờ về
            cho Quản lý duyệt tính công.
          </div>
        </Link>
      )}

      {/* Main Punch Hero Card */}
      <div className="rounded-3xl bg-gradient-to-br from-espresso-950 via-espresso-900 to-espresso-800 text-white p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-amber-200 font-semibold">
              {data ? formatVnFullDate(data.today) : 'Hôm nay'}
            </div>
            <div className="text-3xl font-bold font-mono tracking-tight mt-0.5">{clock}</div>
          </div>
          {activeRec ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Đang làm từ {formatVnTime(activeRec.checkInAt)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-espresso-200">
              Chưa vào ca
            </span>
          )}
        </div>

        {/* Today's scheduled shifts */}
        <div className="rounded-2xl bg-white/10 p-3 space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider text-espresso-200 font-bold flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-amber-300" /> Ca làm hôm nay
          </div>
          {!data || data.todayShifts.length === 0 ? (
            <div className="text-xs text-espresso-200">
              Không có lịch xếp hôm nay (vẫn có thể chấm công tăng cường nếu Quản lý yêu cầu).
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.todayShifts.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedShiftId(s.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                    selectedShiftId === s.id
                      ? 'bg-amber-400 text-espresso-950 border-amber-300'
                      : 'bg-espresso-950/50 text-white border-white/15'
                  }`}
                >
                  {s.shiftName} ({s.startTime}–{s.endTime})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Big 1-tap Action Button */}
        {activeRec ? (
          <button
            onClick={() => setPunchModal('CHECK_OUT')}
            className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-espresso-950 font-extrabold py-4 text-base shadow-md flex items-center justify-center gap-2.5 transition"
          >
            <LogOut className="w-5 h-5" /> CHẤM CÔNG RA CA (QUÉT QR + SELFIE)
          </button>
        ) : (
          <button
            onClick={() => setPunchModal('CHECK_IN')}
            className="w-full rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] text-espresso-950 font-extrabold py-4 text-base shadow-md flex items-center justify-center gap-2.5 transition"
          >
            <QrCode className="w-5 h-5" /> CHẤM CÔNG VÀO CA (QUÉT QR + SELFIE)
          </button>
        )}
      </div>

      {/* Live Monthly Earnings Card */}
      {data?.monthEstimate && (
        <Link href="/staff/payroll" className="card p-4 block hover:bg-cream-50 transition">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 font-bold text-sm text-espresso-900">
              <Wallet className="w-4 h-4 text-amber-600" /> Lương tạm tính tháng {data.month}
            </div>
            <StatusBadge kind="grade" value={data.monthEstimate.attendanceGrade} />
          </div>
          <div className="text-2xl font-extrabold text-espresso-950">
            {formatVnd(data.monthEstimate.netPay)}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-espresso-100 text-center">
            <div>
              <div className="text-xs text-espresso-500">Số ca</div>
              <div className="font-bold text-sm text-espresso-900">
                {data.monthEstimate.totalShifts}
              </div>
            </div>
            <div>
              <div className="text-xs text-espresso-500">Tổng giờ</div>
              <div className="font-bold text-sm text-espresso-900">
                {formatMinutesToHours(data.monthEstimate.totalWorkedMinutes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-espresso-500">Đúng giờ</div>
              <div className="font-bold text-sm text-emerald-700">
                {data.monthEstimate.onTimeRate}%
              </div>
            </div>
          </div>
        </Link>
      )}

      {/* Recent Attendance History */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm text-espresso-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-espresso-600" /> Lịch sử chấm công gần đây
          </h2>
          <Link href="/staff/payroll" className="text-xs font-semibold text-amber-700">
            Xem tất cả
          </Link>
        </div>

        {!data || data.recentRecords.length === 0 ? (
          <p className="text-xs text-espresso-500 text-center py-6">Chưa có dữ liệu chấm công.</p>
        ) : (
          <div className="space-y-2">
            {data.recentRecords.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl bg-cream-50 border border-espresso-100 px-3 py-2.5"
              >
                <div>
                  <div className="text-xs font-bold text-espresso-950">
                    {formatVnFullDate(r.workDate)}
                    {r.scheduledStart && (
                      <span className="font-normal text-espresso-500 ml-1.5">
                        ({r.scheduledStart}–{r.scheduledEnd})
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-espresso-600 mt-0.5 flex items-center gap-2">
                    <span>
                      Vào: <strong>{formatVnTime(r.checkInAt)}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Ra: <strong>{formatVnTime(r.checkOutAt)}</strong>
                    </span>
                    {r.workedMinutes > 0 && (
                      <span className="text-emerald-700 font-semibold">
                        ({formatMinutesToHours(r.workedMinutes)})
                      </span>
                    )}
                  </div>
                </div>
                <StatusBadge kind="attendance" value={r.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      {punchModal && data && (
        <CheckInModal
          action={punchModal}
          staffName={staffName}
          requireSelfie={data.requireSelfie}
          enableGpsCheck={data.enableGpsCheck}
          shiftAssignmentId={selectedShiftId}
          onClose={() => setPunchModal(null)}
          onSuccess={() => {
            setPunchModal(null);
            void loadData();
          }}
        />
      )}
    </div>
  );
}
