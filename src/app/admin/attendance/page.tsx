'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Camera, X, MapPin } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import {
  formatMinutesToHours,
  formatVnDate,
  formatVnFullDate,
  formatVnMonth,
  formatVnTime,
} from '@/lib/time';

interface AttendanceRow {
  id: string;
  userId: string;
  workDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  isOvernight: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInMethod: string | null;
  checkInSelfieUrl: string | null;
  checkOutSelfieUrl: string | null;
  gpsFlag: boolean;
  checkInDistanceM: number | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  excusedLateMinutes: number;
  excusedEarlyMinutes: number;
  workedMinutes: number;
  status: string;
  note: string | null;
  user: {
    id: string;
    employeeCode: string;
    fullName: string;
    position: string;
  };
}

interface SummaryRow {
  userId: string;
  employeeCode: string;
  fullName: string;
  position: string;
  totalShifts: number;
  totalWorkedMinutes: number;
  lateCount: number;
  lateMinutes: number;
  earlyLeaveCount: number;
  absentCount: number;
  missingCheckoutCount: number;
  onTimeRate: number;
  attendanceGrade: string;
}

interface StaffOption {
  id: string;
  fullName: string;
  employeeCode: string;
}

export default function AdminAttendancePage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'daily' | 'summary'>('daily');
  const [month, setMonth] = useState(formatVnMonth());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    recordId: '',
    userId: '',
    workDate: formatVnDate(),
    scheduledStart: '07:00',
    scheduledEnd: '12:00',
    checkInTime: '07:00',
    checkOutTime: '12:00',
    overrideStatus: 'AUTO' as 'AUTO' | 'ABSENT' | 'LEAVE_APPROVED',
    reason: '',
  });

  const loadData = useCallback(async () => {
    const [attRes, stRes] = await Promise.all([
      fetch(`/api/attendance?month=${month}&status=${statusFilter}&summary=true`),
      fetch('/api/staff?activeOnly=true'),
    ]);
    const att = await attRes.json();
    const st = await stRes.json();
    setRecords(att.records || []);
    setSummary(att.monthlySummary || []);
    setStaffList(st.staff || []);
  }, [month, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateManual = () => {
    setManualForm({
      recordId: '',
      userId: staffList[0]?.id || '',
      workDate: formatVnDate(),
      scheduledStart: '07:00',
      scheduledEnd: '12:00',
      checkInTime: '07:00',
      checkOutTime: '12:00',
      overrideStatus: 'AUTO',
      reason: '',
    });
    setManualModal(true);
  };

  const openEditRecord = (r: AttendanceRow) => {
    setManualForm({
      recordId: r.id,
      userId: r.userId,
      workDate: r.workDate,
      scheduledStart: r.scheduledStart || '',
      scheduledEnd: r.scheduledEnd || '',
      checkInTime: r.checkInAt ? formatVnTime(r.checkInAt) : '',
      checkOutTime: r.checkOutAt ? formatVnTime(r.checkOutAt) : '',
      overrideStatus:
        r.status === 'ABSENT'
          ? 'ABSENT'
          : r.status === 'LEAVE_APPROVED'
          ? 'LEAVE_APPROVED'
          : 'AUTO',
      reason: '',
    });
    setManualModal(true);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/attendance/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recordId: manualForm.recordId || undefined,
        userId: manualForm.userId,
        workDate: manualForm.workDate,
        scheduledStart: manualForm.scheduledStart || null,
        scheduledEnd: manualForm.scheduledEnd || null,
        checkInTime: manualForm.overrideStatus === 'AUTO' ? manualForm.checkInTime || null : null,
        checkOutTime: manualForm.overrideStatus === 'AUTO' ? manualForm.checkOutTime || null : null,
        overrideStatus: manualForm.overrideStatus,
        reason: manualForm.reason,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Lưu thất bại.', 'error');
      return;
    }
    toast('Đã lưu chấm công thủ công & ghi Audit Log!', 'success');
    setManualModal(false);
    void loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950">Bảng Chấm công & Tổng hợp Tháng</h1>
          <p className="text-sm text-espresso-600">
            Kiểm tra ảnh Selfie, xử lý quên check-out, điểm danh dự phòng và xem xếp loại chuyên cần.
          </p>
        </div>
        <button onClick={openCreateManual} className="btn-primary">
          <Plus className="w-4 h-4" /> Điểm danh thủ công
        </button>
      </div>

      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex bg-espresso-100/80 p-1 rounded-xl">
          <button
            onClick={() => setTab('daily')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
              tab === 'daily' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
            }`}
          >
            Chi tiết từng ca ({records.length})
          </button>
          <button
            onClick={() => setTab('summary')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
              tab === 'summary' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
            }`}
          >
            Tổng hợp & Xếp loại tháng
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            className="input-field w-auto py-2 text-xs font-semibold"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          {tab === 'daily' && (
            <select
              className="input-field w-auto py-2 text-xs"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="WORKING">Đang trong ca</option>
              <option value="MISSING_CHECKOUT">Quên Check-out</option>
              <option value="LATE">Đi muộn</option>
              <option value="EARLY_LEAVE">Về sớm</option>
              <option value="ABSENT">Vắng không phép</option>
              <option value="ON_TIME">Đúng giờ</option>
            </select>
          )}
        </div>
      </div>

      {tab === 'daily' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream-100 text-espresso-700 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Ngày / Ca</th>
                  <th className="px-4 py-3 text-left">Nhân viên</th>
                  <th className="px-4 py-3 text-left">Vào / Ra</th>
                  <th className="px-4 py-3 text-center">Selfie</th>
                  <th className="px-4 py-3 text-right">Giờ công</th>
                  <th className="px-4 py-3 text-left">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Sửa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-espresso-500">
                      Không có bản ghi chấm công nào trong bộ lọc này.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-cream-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-espresso-950">{formatVnFullDate(r.workDate)}</div>
                        <div className="text-xs text-espresso-500">
                          {r.scheduledStart ? `${r.scheduledStart} – ${r.scheduledEnd}` : 'Ngoài lịch'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-espresso-950">{r.user.fullName}</div>
                        <div className="text-xs text-espresso-500">{r.user.position}</div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div>
                          Vào: <strong>{formatVnTime(r.checkInAt)}</strong>
                          {r.lateMinutes > 0 && (
                            <span className="text-amber-700 ml-1">
                              (+{r.lateMinutes}p{r.excusedLateMinutes > 0 ? `, miễn ${r.excusedLateMinutes}p` : ''})
                            </span>
                          )}
                        </div>
                        <div>
                          Ra: <strong>{formatVnTime(r.checkOutAt)}</strong>
                          {r.earlyLeaveMinutes > 0 && (
                            <span className="text-orange-700 ml-1">(-{r.earlyLeaveMinutes}p)</span>
                          )}
                        </div>
                        {r.gpsFlag && (
                          <div className="text-red-600 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" /> Ngoài vùng GPS ({r.checkInDistanceM ?? '?'}m)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {r.checkInSelfieUrl && (
                            <button
                              onClick={() => setLightboxUrl(r.checkInSelfieUrl)}
                              className="w-9 h-9 rounded-lg overflow-hidden border border-espresso-200 hover:ring-2 ring-amber-400"
                              title="Xem Selfie vào ca"
                            >
                              <img src={r.checkInSelfieUrl} alt="Vào" className="w-full h-full object-cover" />
                            </button>
                          )}
                          {r.checkOutSelfieUrl && (
                            <button
                              onClick={() => setLightboxUrl(r.checkOutSelfieUrl)}
                              className="w-9 h-9 rounded-lg overflow-hidden border border-espresso-200 hover:ring-2 ring-amber-400"
                              title="Xem Selfie ra ca"
                            >
                              <img src={r.checkOutSelfieUrl} alt="Ra" className="w-full h-full object-cover" />
                            </button>
                          )}
                          {!r.checkInSelfieUrl && !r.checkOutSelfieUrl && (
                            <span className="text-xs text-espresso-400 flex items-center gap-1">
                              <Camera className="w-3.5 h-3.5" /> —
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-espresso-900 whitespace-nowrap">
                        {formatMinutesToHours(r.workedMinutes)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge kind="attendance" value={r.status} />
                        {r.note && (
                          <div className="text-[11px] text-espresso-500 mt-0.5 max-w-[200px] truncate">
                            {r.note}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openEditRecord(r)}
                          className="p-2 rounded-lg text-espresso-700 hover:bg-cream-100"
                          title="Chỉnh sửa giờ công"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'summary' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream-100 text-espresso-700 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Nhân viên</th>
                  <th className="px-4 py-3 text-right">Số ca</th>
                  <th className="px-4 py-3 text-right">Tổng giờ</th>
                  <th className="px-4 py-3 text-right">Đi muộn</th>
                  <th className="px-4 py-3 text-right">Quên Check-out</th>
                  <th className="px-4 py-3 text-right">Vắng KP</th>
                  <th className="px-4 py-3 text-right">% Đúng giờ</th>
                  <th className="px-4 py-3 text-center">Xếp loại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {summary.map((s) => (
                  <tr key={s.userId} className="hover:bg-cream-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-espresso-950">{s.fullName}</div>
                      <div className="text-xs text-espresso-500">
                        {s.employeeCode} • {s.position}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{s.totalShifts}</td>
                    <td className="px-4 py-3 text-right font-bold text-espresso-900">
                      {formatMinutesToHours(s.totalWorkedMinutes)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-800">
                      {s.lateCount} lần ({s.lateMinutes}p)
                    </td>
                    <td className="px-4 py-3 text-right text-red-700 font-semibold">
                      {s.missingCheckoutCount}
                    </td>
                    <td className="px-4 py-3 text-right text-red-700 font-semibold">
                      {s.absentCount}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {s.onTimeRate}%
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge kind="grade" value={s.attendanceGrade} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selfie Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setLightboxUrl(null)}
              className="absolute -top-10 right-0 text-white hover:text-amber-300"
            >
              <X className="w-7 h-7" />
            </button>
            <img src={lightboxUrl} alt="Selfie xác thực" className="w-full rounded-2xl shadow-2xl" />
          </div>
        </div>
      )}

      {/* Manual Attendance Modal */}
      {manualModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-espresso-950">
                {manualForm.recordId ? 'Chỉnh sửa giờ chấm công' : 'Điểm danh thủ công dự phòng'}
              </h3>
              <button onClick={() => setManualModal(false)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div>
                <label className="label-text">Nhân viên</label>
                <select
                  required
                  disabled={Boolean(manualForm.recordId)}
                  className="input-field"
                  value={manualForm.userId}
                  onChange={(e) => setManualForm({ ...manualForm, userId: e.target.value })}
                >
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Ngày làm</label>
                  <input
                    type="date"
                    required
                    disabled={Boolean(manualForm.recordId)}
                    className="input-field"
                    value={manualForm.workDate}
                    onChange={(e) => setManualForm({ ...manualForm, workDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text">Loại ghi nhận</label>
                  <select
                    className="input-field"
                    value={manualForm.overrideStatus}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        overrideStatus: e.target.value as 'AUTO' | 'ABSENT' | 'LEAVE_APPROVED',
                      })
                    }
                  >
                    <option value="AUTO">Tính theo giờ Vào / Ra</option>
                    <option value="ABSENT">Đánh dấu Vắng không phép</option>
                    <option value="LEAVE_APPROVED">Đánh dấu Nghỉ có phép</option>
                  </select>
                </div>
              </div>

              {manualForm.overrideStatus === 'AUTO' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label-text">Giờ ca bắt đầu</label>
                      <input
                        type="time"
                        className="input-field"
                        value={manualForm.scheduledStart}
                        onChange={(e) =>
                          setManualForm({ ...manualForm, scheduledStart: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="label-text">Giờ ca kết thúc</label>
                      <input
                        type="time"
                        className="input-field"
                        value={manualForm.scheduledEnd}
                        onChange={(e) =>
                          setManualForm({ ...manualForm, scheduledEnd: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label-text">Giờ VÀO thực tế</label>
                      <input
                        type="time"
                        required
                        className="input-field"
                        value={manualForm.checkInTime}
                        onChange={(e) =>
                          setManualForm({ ...manualForm, checkInTime: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="label-text">Giờ RA thực tế</label>
                      <input
                        type="time"
                        className="input-field"
                        value={manualForm.checkOutTime}
                        onChange={(e) =>
                          setManualForm({ ...manualForm, checkOutTime: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="label-text">Lý do bắt buộc (lưu Audit Log) *</label>
                <input
                  required
                  placeholder="VD: Quên bấm ra ca / Điện thoại hết pin..."
                  className="input-field"
                  value={manualForm.reason}
                  onChange={(e) => setManualForm({ ...manualForm, reason: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManualModal(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" className="btn-primary">
                  Lưu chấm công
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
