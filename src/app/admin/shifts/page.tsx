'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Send,
  Plus,
  Trash2,
  CalendarPlus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import {
  addDaysToDateStr,
  formatVnDate,
  formatVnDateTime,
  formatVnShortDate,
  getWeekdayLabel,
} from '@/lib/time';

interface StaffRow {
  id: string;
  employeeCode: string;
  fullName: string;
  position: string;
}

interface ShiftTemplate {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  requiredStaff: number;
  color: string;
}

interface Assignment {
  id: string;
  userId: string;
  shiftTemplateId: string | null;
  workDate: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  isPublished: boolean;
}

interface Availability {
  id: string;
  userId: string;
  workDate: string;
  shiftTemplateId: string;
}

interface RegWindow {
  id: string;
  title: string;
  weekStart: string;
  weekEnd: string;
  deadline: string;
  status: string;
}

const COLORS = ['#b07847', '#0284c7', '#7c3aed', '#059669', '#d97706', '#e11d48'];

export default function AdminShiftsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'matrix' | 'windows' | 'templates'>('matrix');
  const [anchorDate, setAnchorDate] = useState(formatVnDate());

  const [days, setDays] = useState<string[]>([]);
  const [weekStart, setWeekStart] = useState('');
  const [weekEnd, setWeekEnd] = useState('');
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [windows, setWindows] = useState<RegWindow[]>([]);

  const [cellModal, setCellModal] = useState<{ user: StaffRow; date: string } | null>(null);
  const [newTpl, setNewTpl] = useState({
    name: '',
    startTime: '07:00',
    endTime: '12:00',
    requiredStaff: 2,
    color: '#b07847',
  });
  const [newWin, setNewWin] = useState({
    title: '',
    weekDate: addDaysToDateStr(formatVnDate(), 7),
    deadline: `${addDaysToDateStr(formatVnDate(), 5)}T21:00`,
  });

  const loadSchedule = useCallback(async () => {
    const [schRes, winRes] = await Promise.all([
      fetch(`/api/shift-assignments?weekDate=${anchorDate}`),
      fetch('/api/registration-windows'),
    ]);
    const sch = await schRes.json();
    const win = await winRes.json();
    setDays(sch.days || []);
    setWeekStart(sch.weekStart || '');
    setWeekEnd(sch.weekEnd || '');
    setStaff(sch.staff || []);
    setTemplates(sch.templates || []);
    setAssignments(sch.assignments || []);
    setAvailabilities(sch.availabilities || []);
    setWindows(win.windows || []);
  }, [anchorDate]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const assignShift = async (userId: string, workDate: string, shiftTemplateId: string) => {
    const res = await fetch('/api/shift-assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, workDate, shiftTemplateId, isPublished: true }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không thể xếp ca.', 'error');
      return;
    }
    toast('Đã xếp ca!', 'success');
    setCellModal(null);
    void loadSchedule();
  };

  const removeAssignment = async (id: string) => {
    await fetch(`/api/shift-assignments/${id}`, { method: 'DELETE' });
    void loadSchedule();
  };

  const copyPrevWeek = async () => {
    if (!weekStart) return;
    const res = await fetch('/api/shift-assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'COPY_PREVIOUS_WEEK', targetWeekStart: weekStart }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Sao chép thất bại.', 'error');
      return;
    }
    toast(`Đã sao chép ${d.copied} ca từ tuần trước (chưa công bố).`, 'success');
    void loadSchedule();
  };

  const publishWeek = async () => {
    if (!weekStart) return;
    const res = await fetch('/api/shift-assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'PUBLISH_WEEK', weekStart }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Công bố thất bại.', 'error');
      return;
    }
    toast(`Đã công bố ${d.publishedCount} ca và gửi thông báo tới nhân viên!`, 'success');
    void loadSchedule();
  };

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/shift-templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newTpl, requiredStaff: Number(newTpl.requiredStaff) }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không tạo được mẫu ca.', 'error');
      return;
    }
    toast('Đã thêm mẫu ca mới!', 'success');
    setNewTpl({ name: '', startTime: '07:00', endTime: '12:00', requiredStaff: 2, color: '#b07847' });
    void loadSchedule();
  };

  const deleteTemplate = async (id: string) => {
    await fetch(`/api/shift-templates/${id}`, { method: 'DELETE' });
    toast('Đã ẩn mẫu ca.', 'info');
    void loadSchedule();
  };

  const createWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/registration-windows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newWin.title || undefined,
        weekDate: newWin.weekDate,
        deadline: new Date(newWin.deadline).toISOString(),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không mở được đợt đăng ký.', 'error');
      return;
    }
    toast('Đã mở đợt đăng ký ca và thông báo cho nhân viên!', 'success');
    setNewWin({ ...newWin, title: '' });
    void loadSchedule();
  };

  const toggleWindowStatus = async (w: RegWindow) => {
    const next = w.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    await fetch(`/api/registration-windows/${w.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    void loadSchedule();
  };

  const tplColorMap = new Map(templates.map((t) => [t.id, t.color]));
  const unpublishedCount = assignments.filter((a) => !a.isPublished).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950">Quản lý Ca làm việc & Xếp lịch</h1>
          <p className="text-sm text-espresso-600">
            Mở đợt đăng ký ca rảnh, xếp lịch tuần trực quan và gửi lịch tới nhân viên.
          </p>
        </div>

        <div className="flex bg-espresso-100/80 p-1 rounded-xl self-start">
          {[
            { id: 'matrix', label: 'Xếp lịch tuần' },
            { id: 'windows', label: 'Đợt đăng ký' },
            { id: 'templates', label: 'Mẫu ca' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tab === t.id ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: WEEKLY SCHEDULE MATRIX */}
      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAnchorDate(addDaysToDateStr(anchorDate, -7))}
                className="btn-secondary p-2"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setAnchorDate(formatVnDate())}
                className="btn-secondary text-xs px-3 py-2"
              >
                Tuần này
              </button>
              <button
                onClick={() => setAnchorDate(addDaysToDateStr(anchorDate, 7))}
                className="btn-secondary p-2"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="font-bold text-sm text-espresso-900 ml-1">
                {weekStart && `${formatVnShortDate(weekStart)} – ${formatVnShortDate(weekEnd)}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={copyPrevWeek} className="btn-secondary text-xs">
                <Copy className="w-3.5 h-3.5" /> Sao chép tuần trước
              </button>
              <button onClick={publishWeek} className="btn-primary text-xs">
                <Send className="w-3.5 h-3.5" /> Công bố lịch
                {unpublishedCount > 0 && (
                  <span className="ml-1 rounded-full bg-amber-400 text-espresso-950 px-1.5 py-0.2 text-[10px]">
                    {unpublishedCount} nháp
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-cream-100 text-espresso-800">
                  <tr>
                    <th className="p-3 text-left border-b border-r border-espresso-100 min-w-[160px] sticky left-0 bg-cream-100 z-10">
                      Nhân viên
                    </th>
                    {days.map((d) => {
                      const isToday = d === formatVnDate();
                      return (
                        <th
                          key={d}
                          className={`p-2.5 text-center border-b border-r border-espresso-100 min-w-[125px] ${
                            isToday ? 'bg-amber-100/70 text-espresso-950' : ''
                          }`}
                        >
                          <div className="font-bold">{getWeekdayLabel(d)}</div>
                          <div className="text-[11px] font-medium text-espresso-500">
                            {formatVnShortDate(d)}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id} className="border-b border-espresso-100">
                      <td className="p-3 border-r border-espresso-100 sticky left-0 bg-white z-10">
                        <div className="font-bold text-espresso-950">{s.fullName}</div>
                        <div className="text-[11px] text-espresso-500">{s.position}</div>
                      </td>
                      {days.map((d) => {
                        const cellAssigns = assignments.filter(
                          (a) => a.userId === s.id && a.workDate === d
                        );
                        const cellAvails = availabilities.filter(
                          (av) => av.userId === s.id && av.workDate === d
                        );
                        return (
                          <td
                            key={d}
                            className="p-1.5 border-r border-espresso-100 align-top bg-white hover:bg-cream-50/70"
                          >
                            <div className="space-y-1">
                              {cellAssigns.map((a) => {
                                const color =
                                  (a.shiftTemplateId && tplColorMap.get(a.shiftTemplateId)) ||
                                  '#b07847';
                                return (
                                  <div
                                    key={a.id}
                                    style={{ borderLeftColor: color }}
                                    className={`group relative rounded-lg border border-espresso-200 border-l-4 px-2 py-1 ${
                                      a.isPublished ? 'bg-cream-50' : 'bg-amber-50/60 border-dashed'
                                    }`}
                                  >
                                    <div className="font-bold text-espresso-950 pr-4 truncate">
                                      {a.shiftName}
                                    </div>
                                    <div className="text-[10px] text-espresso-600">
                                      {a.startTime}–{a.endTime}
                                      {!a.isPublished && ' • Nháp'}
                                    </div>
                                    <button
                                      onClick={() => removeAssignment(a.id)}
                                      className="absolute top-1 right-1 opacity-60 hover:opacity-100 text-red-600"
                                      title="Xóa ca"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                );
                              })}

                              {cellAvails.length > 0 && cellAssigns.length === 0 && (
                                <div className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                                  ✓ Đăng ký {cellAvails.length} ca rảnh
                                </div>
                              )}

                              <button
                                onClick={() => setCellModal({ user: s, date: d })}
                                className="w-full rounded-lg border border-dashed border-espresso-200 py-1 text-[11px] text-espresso-400 hover:border-espresso-500 hover:text-espresso-800 transition"
                              >
                                + Xếp ca
                              </button>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {/* Staffing coverage summary row */}
                  <tr className="bg-cream-50">
                    <td className="p-3 font-bold text-espresso-800 border-r border-espresso-100 sticky left-0 bg-cream-50">
                      Định biên / ngày
                    </td>
                    {days.map((d) => (
                      <td key={d} className="p-2 border-r border-espresso-100 align-top space-y-1">
                        {templates.map((tpl) => {
                          const count = assignments.filter(
                            (a) => a.workDate === d && a.shiftTemplateId === tpl.id
                          ).length;
                          const ok = count >= tpl.requiredStaff;
                          return (
                            <div
                              key={tpl.id}
                              className={`flex items-center justify-between text-[11px] rounded px-1.5 py-0.5 ${
                                ok ? 'text-emerald-800 bg-emerald-50' : 'text-amber-900 bg-amber-50'
                              }`}
                            >
                              <span className="truncate">{tpl.name}</span>
                              <span className="font-bold flex items-center gap-0.5">
                                {count}/{tpl.requiredStaff}
                                {ok ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTRATION WINDOWS */}
      {tab === 'windows' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="card p-5 space-y-4">
            <div className="font-bold text-espresso-950 flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-amber-600" /> Mở đợt đăng ký ca rảnh
            </div>
            <form onSubmit={createWindow} className="space-y-3">
              <div>
                <label className="label-text">Tuần làm việc (chọn 1 ngày trong tuần)</label>
                <input
                  type="date"
                  required
                  className="input-field"
                  value={newWin.weekDate}
                  onChange={(e) => setNewWin({ ...newWin, weekDate: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Hạn chót nhân viên đăng ký</label>
                <input
                  type="datetime-local"
                  required
                  className="input-field"
                  value={newWin.deadline}
                  onChange={(e) => setNewWin({ ...newWin, deadline: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Tiêu đề (tùy chọn)</label>
                <input
                  placeholder="Để trống tự đặt theo tuần"
                  className="input-field"
                  value={newWin.title}
                  onChange={(e) => setNewWin({ ...newWin, title: e.target.value })}
                />
              </div>
              <button type="submit" className="btn-primary w-full">
                Mở đợt đăng ký & Thông báo NV
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 card p-5 space-y-3">
            <div className="font-bold text-espresso-950">Danh sách các đợt đăng ký</div>
            {windows.length === 0 ? (
              <p className="text-sm text-espresso-500 py-6 text-center">Chưa có đợt đăng ký nào.</p>
            ) : (
              <div className="space-y-2.5">
                {windows.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-espresso-100 bg-cream-50 p-3.5"
                  >
                    <div>
                      <div className="font-bold text-espresso-950">{w.title}</div>
                      <div className="text-xs text-espresso-600 mt-0.5">
                        Áp dụng: {formatVnShortDate(w.weekStart)} – {formatVnShortDate(w.weekEnd)} •
                        Hạn chót: <strong>{formatVnDateTime(w.deadline)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          w.status === 'OPEN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {w.status === 'OPEN' ? 'Đang mở' : 'Đã đóng'}
                      </span>
                      <button
                        onClick={() => toggleWindowStatus(w)}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        {w.status === 'OPEN' ? 'Đóng sớm' : 'Mở lại'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SHIFT TEMPLATES */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="card p-5 space-y-4">
            <div className="font-bold text-espresso-950 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" /> Tạo mẫu ca mới
            </div>
            <form onSubmit={createTemplate} className="space-y-3">
              <div>
                <label className="label-text">Tên ca *</label>
                <input
                  required
                  placeholder="VD: Ca Sáng, Ca Tối, Ca Đêm"
                  className="input-field"
                  value={newTpl.name}
                  onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Giờ bắt đầu</label>
                  <input
                    type="time"
                    required
                    className="input-field"
                    value={newTpl.startTime}
                    onChange={(e) => setNewTpl({ ...newTpl, startTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text">Giờ kết thúc</label>
                  <input
                    type="time"
                    required
                    className="input-field"
                    value={newTpl.endTime}
                    onChange={(e) => setNewTpl({ ...newTpl, endTime: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label-text">Định biên nhân viên tối thiểu / ca</label>
                <input
                  type="number"
                  min={1}
                  required
                  className="input-field"
                  value={newTpl.requiredStaff}
                  onChange={(e) => setNewTpl({ ...newTpl, requiredStaff: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label-text">Màu nhận diện</label>
                <div className="flex gap-2">
                  {COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setNewTpl({ ...newTpl, color: c })}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full ${
                        newTpl.color === c ? 'ring-2 ring-offset-2 ring-espresso-900' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <button type="submit" className="btn-primary w-full">
                <Plus className="w-4 h-4" /> Thêm mẫu ca
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 card p-5 space-y-3">
            <div className="font-bold text-espresso-950">Danh sách Mẫu ca đang áp dụng</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {templates.map((t) => (
                <div
                  key={t.id}
                  style={{ borderLeftColor: t.color }}
                  className="flex items-center justify-between rounded-xl border border-espresso-100 border-l-4 bg-cream-50 p-3.5"
                >
                  <div>
                    <div className="font-bold text-espresso-950">
                      {t.name}{' '}
                      {t.isOvernight && (
                        <span className="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded ml-1">
                          Qua đêm
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-espresso-600">
                      {t.startTime} – {t.endTime} • Định biên: <strong>{t.requiredStaff} người</strong>
                    </div>
                  </div>
                  <button
                    onClick={() => deleteTemplate(t.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Assign Shift Modal */}
      {cellModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-espresso-950">Xếp ca cho {cellModal.user.fullName}</h3>
                <p className="text-xs text-espresso-500">
                  {getWeekdayLabel(cellModal.date)}, ngày {formatVnShortDate(cellModal.date)}
                </p>
              </div>
              <button onClick={() => setCellModal(null)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>

            <div className="space-y-2">
              {templates.map((tpl) => {
                const isRegistered = availabilities.some(
                  (av) =>
                    av.userId === cellModal.user.id &&
                    av.workDate === cellModal.date &&
                    av.shiftTemplateId === tpl.id
                );
                return (
                  <button
                    key={tpl.id}
                    onClick={() => assignShift(cellModal.user.id, cellModal.date, tpl.id)}
                    style={{ borderLeftColor: tpl.color }}
                    className="w-full flex items-center justify-between rounded-xl border border-espresso-200 border-l-4 px-3.5 py-3 text-left hover:bg-cream-100 transition"
                  >
                    <div>
                      <div className="font-bold text-sm text-espresso-950">{tpl.name}</div>
                      <div className="text-xs text-espresso-600">
                        {tpl.startTime} – {tpl.endTime}
                      </div>
                    </div>
                    {isRegistered && (
                      <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        NV rảnh
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
