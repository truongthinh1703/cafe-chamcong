'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarCheck2, Save, Clock } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import {
  addDaysToDateStr,
  formatVnDate,
  formatVnDateTime,
  formatVnShortDate,
  getWeekdayLabel,
  getWeekRange,
} from '@/lib/time';

interface Assignment {
  id: string;
  workDate: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
}

interface ShiftTemplate {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  color: string;
}

interface RegWindow {
  id: string;
  title: string;
  weekStart: string;
  weekEnd: string;
  deadline: string;
  status: string;
}

export default function StaffSchedulePage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'my' | 'register'>('my');
  const [anchorDate, setAnchorDate] = useState(formatVnDate());
  const [days, setDays] = useState<string[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [windows, setWindows] = useState<RegWindow[]>([]);
  const [selectedWindowId, setSelectedWindowId] = useState('');
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const loadSchedule = useCallback(async () => {
    const res = await fetch(`/api/shift-assignments?weekDate=${anchorDate}`);
    const d = await res.json();
    setDays(d.days || []);
    setAssignments(d.assignments || []);
  }, [anchorDate]);

  const loadRegistration = useCallback(async () => {
    const [tRes, wRes] = await Promise.all([
      fetch('/api/shift-templates'),
      fetch('/api/registration-windows'),
    ]);
    const tData = await tRes.json();
    const wData = await wRes.json();
    setTemplates(tData.templates || []);
    const openWins = (wData.windows || []).filter((w: RegWindow) => w.status === 'OPEN');
    setWindows(openWins);
    if (openWins.length > 0 && !selectedWindowId) {
      setSelectedWindowId(openWins[0].id);
    }
  }, [selectedWindowId]);

  useEffect(() => {
    void loadSchedule();
    void loadRegistration();
  }, [loadSchedule, loadRegistration]);

  useEffect(() => {
    if (!selectedWindowId) return;
    fetch(`/api/availabilities?windowId=${selectedWindowId}`)
      .then((r) => r.json())
      .then((d) => {
        const set = new Set<string>();
        for (const a of d.availabilities || []) {
          set.add(`${a.workDate}|${a.shiftTemplateId}`);
        }
        setSelectedSlots(set);
      });
  }, [selectedWindowId]);

  const toggleSlot = (workDate: string, shiftTemplateId: string) => {
    const key = `${workDate}|${shiftTemplateId}`;
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSaveAvail = async () => {
    if (!selectedWindowId) return;
    setSaving(true);
    try {
      const slots = Array.from(selectedSlots).map((k) => {
        const [workDate, shiftTemplateId] = k.split('|');
        return { workDate, shiftTemplateId };
      });
      const res = await fetch('/api/availabilities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ windowId: selectedWindowId, slots }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Lưu đăng ký thất bại.', 'error');
        return;
      }
      toast(`Đã lưu ${d.count} ca rảnh thành công!`, 'success');
    } finally {
      setSaving(false);
    }
  };

  const activeWindow = windows.find((w) => w.id === selectedWindowId);
  const windowDays = activeWindow ? getWeekRange(activeWindow.weekStart).days : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 bg-espresso-100 p-1 rounded-xl">
        <button
          onClick={() => setTab('my')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === 'my' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
          }`}
        >
          Lịch làm của tôi
        </button>
        <button
          onClick={() => setTab('register')}
          className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            tab === 'register' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
          }`}
        >
          Đăng ký ca rảnh
          {windows.length > 0 && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
          )}
        </button>
      </div>

      {tab === 'my' && (
        <div className="space-y-3">
          <div className="card p-3 flex items-center justify-between">
            <button
              onClick={() => setAnchorDate(addDaysToDateStr(anchorDate, -7))}
              className="p-2 rounded-lg hover:bg-cream-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center">
              <div className="text-sm font-bold text-espresso-950">
                {days[0] && `${formatVnShortDate(days[0])} – ${formatVnShortDate(days[6])}`}
              </div>
              <button
                onClick={() => setAnchorDate(formatVnDate())}
                className="text-[11px] text-amber-700 font-semibold"
              >
                Về tuần hiện tại
              </button>
            </div>
            <button
              onClick={() => setAnchorDate(addDaysToDateStr(anchorDate, 7))}
              className="p-2 rounded-lg hover:bg-cream-100"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            {days.map((d) => {
              const dayShifts = assignments.filter((a) => a.workDate === d);
              const isToday = d === formatVnDate();
              return (
                <div
                  key={d}
                  className={`card p-3.5 ${isToday ? 'ring-2 ring-amber-400 bg-amber-50/40' : ''}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                          isToday ? 'bg-espresso-900 text-amber-300' : 'bg-cream-100 text-espresso-800'
                        }`}
                      >
                        {getWeekdayLabel(d)}
                      </span>
                      <span className="text-sm font-bold text-espresso-950">
                        {formatVnShortDate(d)}
                      </span>
                      {isToday && <span className="text-xs font-semibold text-amber-700">Hôm nay</span>}
                    </div>
                    <span className="text-xs text-espresso-500">
                      {dayShifts.length > 0 ? `${dayShifts.length} ca` : 'Nghỉ'}
                    </span>
                  </div>

                  {dayShifts.length === 0 ? (
                    <div className="text-xs text-espresso-400">Không có ca được xếp</div>
                  ) : (
                    <div className="space-y-1.5">
                      {dayShifts.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-xl bg-cream-50 border border-espresso-100 px-3 py-2"
                        >
                          <div className="font-bold text-sm text-espresso-900">{s.shiftName}</div>
                          <div className="flex items-center gap-1 text-xs font-semibold text-espresso-700">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            {s.startTime} – {s.endTime}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'register' && (
        <div className="space-y-3">
          {windows.length === 0 ? (
            <div className="card p-8 text-center space-y-2">
              <CalendarCheck2 className="w-10 h-10 mx-auto text-espresso-300" />
              <div className="font-bold text-espresso-900">Hiện chưa có đợt đăng ký ca nào mở</div>
              <p className="text-xs text-espresso-500">
                Khi Quản lý mở đợt đăng ký tuần mới, hệ thống sẽ báo qua chuông thông báo.
              </p>
            </div>
          ) : (
            <>
              <div className="card p-4 space-y-2">
                <select
                  className="input-field font-semibold"
                  value={selectedWindowId}
                  onChange={(e) => setSelectedWindowId(e.target.value)}
                >
                  {windows.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
                </select>
                {activeWindow && (
                  <div className="text-xs text-espresso-600">
                    Hạn đăng ký: <strong className="text-red-700">{formatVnDateTime(activeWindow.deadline)}</strong>
                    <br />
                    Chạm vào các ca bạn có thể đi làm rồi bấm <strong>Lưu đăng ký</strong>.
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {windowDays.map((d) => (
                  <div key={d} className="card p-3 space-y-2">
                    <div className="text-xs font-bold text-espresso-900">
                      {getWeekdayLabel(d)} • {formatVnShortDate(d)}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {templates.map((t) => {
                        const checked = selectedSlots.has(`${d}|${t.id}`);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => toggleSlot(d, t.id)}
                            className={`rounded-xl border px-2 py-2 text-left transition ${
                              checked
                                ? 'bg-espresso-900 border-espresso-900 text-white shadow-sm'
                                : 'bg-cream-50 border-espresso-200 text-espresso-800 hover:bg-cream-100'
                            }`}
                          >
                            <div className="text-xs font-bold truncate">{t.name}</div>
                            <div
                              className={`text-[10px] ${
                                checked ? 'text-amber-200' : 'text-espresso-500'
                              }`}
                            >
                              {t.startTime}-{t.endTime}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={handleSaveAvail}
                disabled={saving}
                className="btn-primary w-full py-3 sticky bottom-20 shadow-lg"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Đang lưu...' : `Lưu đăng ký (${selectedSlots.size} ca đã chọn)`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
