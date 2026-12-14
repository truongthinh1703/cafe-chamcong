'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Send, ArrowLeftRight, CheckCircle2, FileText } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { formatVnDate, formatVnFullDate, formatVnMonth } from '@/lib/time';

interface RequestRow {
  id: string;
  userId: string;
  type: 'LEAVE' | 'LATE_EARLY' | 'SHIFT_SWAP' | 'ATTENDANCE_FIX';
  workDate: string;
  subType: string | null;
  requestedMinutes: number | null;
  targetUserId: string | null;
  targetAccepted: boolean;
  proposedCheckIn: string | null;
  proposedCheckOut: string | null;
  reason: string;
  status: string;
  reviewNote: string | null;
  user: { id: string; fullName: string } | null;
  targetUser: { id: string; fullName: string } | null;
  shift: { shiftName: string; startTime: string; endTime: string } | null;
}

interface MyShift {
  id: string;
  workDate: string;
  shiftName: string;
  startTime: string;
  endTime: string;
}

interface Coworker {
  id: string;
  fullName: string;
  position: string;
}

interface MissingRec {
  id: string;
  workDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  status: string;
}

const TYPE_TITLE: Record<string, string> = {
  LEAVE: 'Xin nghỉ',
  LATE_EARLY: 'Xin đi muộn / về sớm',
  SHIFT_SWAP: 'Đổi / Nhường ca',
  ATTENDANCE_FIX: 'Giải trình giờ công',
};

export default function StaffRequestsPage() {
  const { toast } = useToast();
  const [meId, setMeId] = useState('');
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [myShifts, setMyShifts] = useState<MyShift[]>([]);
  const [coworkers, setCoworkers] = useState<Coworker[]>([]);
  const [missingRecords, setMissingRecords] = useState<MissingRec[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    type: 'LATE_EARLY' as 'LEAVE' | 'LATE_EARLY' | 'SHIFT_SWAP' | 'ATTENDANCE_FIX',
    workDate: formatVnDate(),
    subType: 'LATE' as 'LATE' | 'EARLY',
    requestedMinutes: 15,
    shiftAssignmentId: '',
    targetUserId: '',
    attendanceRecordId: '',
    proposedCheckIn: '',
    proposedCheckOut: '',
    reason: '',
  });

  const loadData = useCallback(async () => {
    const [meRes, reqRes, shRes, stRes, attRes] = await Promise.all([
      fetch('/api/auth/me'),
      fetch('/api/requests'),
      fetch(`/api/shift-assignments?weekDate=${formatVnDate()}`),
      fetch('/api/staff'),
      fetch(`/api/attendance?month=${formatVnMonth()}`),
    ]);
    const [me, req, sh, st, att] = await Promise.all([
      meRes.json(),
      reqRes.json(),
      shRes.json(),
      stRes.json(),
      attRes.json(),
    ]);
    setMeId(me.user?.id || '');
    setRequests(req.requests || []);
    setMyShifts(sh.assignments || []);
    setCoworkers((st.staff || []).filter((u: Coworker) => u.id !== me.user?.id));
    setMissingRecords(
      (att.records || []).filter(
        (r: MissingRec) => r.status === 'MISSING_CHECKOUT' || r.status === 'WORKING'
      )
    );
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        type: form.type,
        workDate: form.workDate,
        reason: form.reason,
      };
      if (form.type === 'LATE_EARLY') {
        payload.subType = form.subType;
        payload.requestedMinutes = Number(form.requestedMinutes);
      } else if (form.type === 'SHIFT_SWAP') {
        const chosenShift = myShifts.find((s) => s.id === form.shiftAssignmentId);
        if (chosenShift) payload.workDate = chosenShift.workDate;
        payload.shiftAssignmentId = form.shiftAssignmentId || null;
        payload.targetUserId = form.targetUserId || null;
      } else if (form.type === 'ATTENDANCE_FIX') {
        payload.attendanceRecordId = form.attendanceRecordId || null;
        payload.proposedCheckIn = form.proposedCheckIn || null;
        payload.proposedCheckOut = form.proposedCheckOut || null;
      }

      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Gửi đơn thất bại.', 'error');
        return;
      }
      toast('Đã gửi đơn thành công! Chờ Quản lý duyệt.', 'success');
      setForm({ ...form, reason: '', proposedCheckIn: '', proposedCheckOut: '' });
      void loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const acceptSwap = async (id: string) => {
    const res = await fetch(`/api/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ACCEPT_SWAP' }),
    });
    if (res.ok) {
      toast('Đã xác nhận nhận ca! Chờ Quản lý duyệt cuối.', 'success');
      void loadData();
    }
  };

  const incomingSwaps = requests.filter(
    (r) => r.type === 'SHIFT_SWAP' && r.targetUserId === meId && r.status === 'PENDING' && !r.targetAccepted
  );
  const myRequests = requests.filter((r) => r.userId === meId);

  return (
    <div className="space-y-4">
      {/* Incoming Shift Swap Invitations */}
      {incomingSwaps.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
          <div className="font-bold text-sm text-amber-950 flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-amber-700" /> Đồng nghiệp mời bạn nhận ca
          </div>
          {incomingSwaps.map((r) => (
            <div key={r.id} className="rounded-xl bg-white p-3 border border-amber-200 space-y-2">
              <div className="text-xs text-espresso-800">
                <strong>{r.user?.fullName}</strong> muốn nhường{' '}
                <strong>
                  {r.shift ? `${r.shift.shiftName} (${r.shift.startTime}–${r.shift.endTime})` : 'ca làm'}
                </strong>{' '}
                ngày <strong>{formatVnFullDate(r.workDate)}</strong>.
                <div className="text-espresso-500 mt-0.5">Lý do: {r.reason}</div>
              </div>
              <button onClick={() => acceptSwap(r.id)} className="btn-primary w-full py-2 text-xs">
                <CheckCircle2 className="w-4 h-4" /> Đồng ý nhận ca này
              </button>
            </div>
          ))}
        </div>
      )}

      {/* New Request Form */}
      <div className="card p-4 space-y-4">
        <div className="font-bold text-espresso-950 flex items-center gap-2">
          <FileText className="w-4 h-4 text-amber-600" /> Tạo đơn từ mới
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label-text">Loại đơn</label>
            <div className="grid grid-cols-2 gap-2">
              {(['LATE_EARLY', 'LEAVE', 'SHIFT_SWAP', 'ATTENDANCE_FIX'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, type: t })}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    form.type === t
                      ? 'bg-espresso-900 text-white border-espresso-900'
                      : 'bg-cream-50 text-espresso-800 border-espresso-200'
                  }`}
                >
                  {TYPE_TITLE[t]}
                </button>
              ))}
            </div>
          </div>

          {form.type !== 'SHIFT_SWAP' && (
            <div>
              <label className="label-text">Ngày áp dụng</label>
              <input
                type="date"
                required
                className="input-field"
                value={form.workDate}
                onChange={(e) => setForm({ ...form, workDate: e.target.value })}
              />
            </div>
          )}

          {form.type === 'LATE_EARLY' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label-text">Hình thức</label>
                <select
                  className="input-field"
                  value={form.subType}
                  onChange={(e) => setForm({ ...form, subType: e.target.value as 'LATE' | 'EARLY' })}
                >
                  <option value="LATE">Xin đi muộn</option>
                  <option value="EARLY">Xin về sớm</option>
                </select>
              </div>
              <div>
                <label className="label-text">Số phút xin</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  required
                  className="input-field"
                  value={form.requestedMinutes}
                  onChange={(e) => setForm({ ...form, requestedMinutes: Number(e.target.value) })}
                />
              </div>
            </div>
          )}

          {form.type === 'SHIFT_SWAP' && (
            <div className="space-y-3">
              <div>
                <label className="label-text">Chọn ca của bạn muốn đổi</label>
                <select
                  required
                  className="input-field"
                  value={form.shiftAssignmentId}
                  onChange={(e) => setForm({ ...form, shiftAssignmentId: e.target.value })}
                >
                  <option value="">-- Chọn ca trong tuần --</option>
                  {myShifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatVnFullDate(s.workDate)} — {s.shiftName} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-text">Đồng nghiệp nhận ca thay</label>
                <select
                  required
                  className="input-field"
                  value={form.targetUserId}
                  onChange={(e) => setForm({ ...form, targetUserId: e.target.value })}
                >
                  <option value="">-- Chọn đồng nghiệp --</option>
                  {coworkers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.position})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {form.type === 'ATTENDANCE_FIX' && (
            <div className="space-y-3">
              {missingRecords.length > 0 && (
                <div>
                  <label className="label-text">Chọn ca quên check-out (nếu có)</label>
                  <select
                    className="input-field"
                    value={form.attendanceRecordId}
                    onChange={(e) => {
                      const rec = missingRecords.find((r) => r.id === e.target.value);
                      setForm({
                        ...form,
                        attendanceRecordId: e.target.value,
                        workDate: rec ? rec.workDate : form.workDate,
                      });
                    }}
                  >
                    <option value="">-- Chọn hoặc tự nhập ngày bên trên --</option>
                    {missingRecords.map((r) => (
                      <option key={r.id} value={r.id}>
                        {formatVnFullDate(r.workDate)} ({r.scheduledStart || '--'}–{r.scheduledEnd || '--'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Giờ VÀO đề xuất</label>
                  <input
                    type="time"
                    className="input-field"
                    value={form.proposedCheckIn}
                    onChange={(e) => setForm({ ...form, proposedCheckIn: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text">Giờ RA đề xuất</label>
                  <input
                    type="time"
                    className="input-field"
                    value={form.proposedCheckOut}
                    onChange={(e) => setForm({ ...form, proposedCheckOut: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="label-text">Lý do chi tiết *</label>
            <textarea
              required
              rows={2}
              placeholder="VD: Kẹt lịch thi trên trường 15 phút / Quên bấm check-out lúc đóng quán..."
              className="input-field"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            <Send className="w-4 h-4" /> {submitting ? 'Đang gửi...' : 'Gửi đơn cho Quản lý'}
          </button>
        </form>
      </div>

      {/* My Submitted Requests */}
      <div className="card p-4 space-y-3">
        <h2 className="font-bold text-sm text-espresso-900">Đơn của tôi ({myRequests.length})</h2>
        {myRequests.length === 0 ? (
          <p className="text-xs text-espresso-500 text-center py-4">Bạn chưa gửi đơn nào.</p>
        ) : (
          <div className="space-y-2.5">
            {myRequests.map((r) => (
              <div key={r.id} className="rounded-xl bg-cream-50 border border-espresso-100 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-espresso-950">
                    {TYPE_TITLE[r.type]} • {formatVnFullDate(r.workDate)}
                  </span>
                  <StatusBadge kind="request" value={r.status} />
                </div>
                {r.type === 'LATE_EARLY' && (
                  <div className="text-xs text-amber-800 font-semibold">
                    {r.subType === 'LATE' ? 'Xin đi muộn' : 'Xin về sớm'} {r.requestedMinutes} phút
                  </div>
                )}
                {r.type === 'SHIFT_SWAP' && r.targetUser && (
                  <div className="text-xs text-espresso-700">
                    Đổi cho: <strong>{r.targetUser.fullName}</strong>{' '}
                    ({r.targetAccepted ? '✓ Đã đồng ý' : 'Chờ đồng nghiệp xác nhận'})
                  </div>
                )}
                {r.type === 'ATTENDANCE_FIX' && (
                  <div className="text-xs text-espresso-700">
                    Đề xuất: Vào {r.proposedCheckIn || '--'} / Ra {r.proposedCheckOut || '--'}
                  </div>
                )}
                <div className="text-xs text-espresso-600">{r.reason}</div>
                {r.reviewNote && (
                  <div className="text-xs text-espresso-500 italic pt-1 border-t border-espresso-100">
                    Phản hồi Quản lý: {r.reviewNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
