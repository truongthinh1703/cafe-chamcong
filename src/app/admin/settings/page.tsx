'use client';

import React, { useEffect, useState } from 'react';
import {
  Save,
  RefreshCw,
  MapPin,
  Plus,
  Trash2,
  Send,
  Shield,
  CalendarHeart,
  Gift,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { formatVnd } from '@/lib/time';

interface SettingsState {
  shopName: string;
  shopAddress: string;
  kioskPin: string;
  qrStepSeconds: number;
  requireSelfie: boolean;
  enableGpsCheck: boolean;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsRadiusMeters: number;
  gpsStrictMode: boolean;
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  roundingMinutes: number;
  penaltyMode: 'TIERED' | 'PER_MINUTE';
  penaltyPerMinute: number;
  penaltyTier1MaxMinutes: number;
  penaltyTier1Amount: number;
  penaltyTier2Amount: number;
  absentPenaltyAmount: number;
  missingCheckoutAfterMinutes: number;
  telegramBotToken: string;
  telegramChatId: string;
}

interface HolidayItem {
  id: string;
  date: string;
  name: string;
  multiplier: number;
}

interface AllowanceTypeItem {
  id: string;
  name: string;
  calcType: string;
  defaultAmount: number;
}

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<SettingsState | null>(null);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [allowanceTypes, setAllowanceTypes] = useState<AllowanceTypeItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [newHoliday, setNewHoliday] = useState({ date: '', name: '', multiplier: 2 });
  const [newAllowance, setNewAllowance] = useState({
    name: '',
    calcType: 'PER_SHIFT' as 'PER_SHIFT' | 'FIXED_MONTHLY',
    defaultAmount: 20000,
  });

  const loadAll = async () => {
    const [sRes, hRes, aRes] = await Promise.all([
      fetch('/api/settings'),
      fetch('/api/holidays'),
      fetch('/api/allowances'),
    ]);
    const [sData, hData, aData] = await Promise.all([sRes.json(), hRes.json(), aRes.json()]);
    if (sData.settings) {
      setSettings({
        ...sData.settings,
        kioskPin: sData.settings.kioskPin || '1234',
        telegramBotToken: sData.settings.telegramBotToken || '',
        telegramChatId: sData.settings.telegramChatId || '',
      });
    }
    setHolidays(hData.holidays || []);
    setAllowanceTypes(aData.allowanceTypes || []);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSave = async (rotateKioskSecret = false) => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          telegramBotToken: settings.telegramBotToken || null,
          telegramChatId: settings.telegramChatId || null,
          rotateKioskSecret,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Lưu thất bại (chỉ Chủ quán mới có quyền).', 'error');
        return;
      }
      toast(
        rotateKioskSecret
          ? 'Đã đổi khóa bảo mật QR Kiosk thành công!'
          : 'Đã lưu cấu hình quán!',
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const grabMyLocation = () => {
    if (!navigator.geolocation) {
      toast('Trình duyệt không hỗ trợ GPS.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                gpsLat: Number(pos.coords.latitude.toFixed(6)),
                gpsLng: Number(pos.coords.longitude.toFixed(6)),
              }
            : prev
        );
        toast('Đã lấy tọa độ GPS hiện tại!', 'success');
      },
      () => toast('Không thể lấy GPS. Hãy cấp quyền vị trí trên trình duyệt.', 'error'),
      { enableHighAccuracy: true }
    );
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/holidays', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newHoliday, multiplier: Number(newHoliday.multiplier) }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không thêm được ngày lễ.', 'error');
      return;
    }
    toast('Đã thêm ngày lễ!', 'success');
    setNewHoliday({ date: '', name: '', multiplier: 2 });
    void loadAll();
  };

  const deleteHoliday = async (id: string) => {
    await fetch(`/api/holidays/${id}`, { method: 'DELETE' });
    void loadAll();
  };

  const addAllowanceType = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/allowances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'TYPE',
        name: newAllowance.name,
        calcType: newAllowance.calcType,
        defaultAmount: Number(newAllowance.defaultAmount),
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast(d.error || 'Lỗi thêm phụ cấp.', 'error');
      return;
    }
    toast('Đã thêm loại phụ cấp!', 'success');
    setNewAllowance({ name: '', calcType: 'PER_SHIFT', defaultAmount: 20000 });
    void loadAll();
  };

  const deleteAllowanceType = async (id: string) => {
    await fetch(`/api/allowances/${id}?kind=type`, { method: 'DELETE' });
    void loadAll();
  };

  if (!settings) {
    return <div className="py-12 text-center text-espresso-500">Đang tải cấu hình quán...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950">Cài đặt Quán & Quy tắc Chấm công</h1>
          <p className="text-sm text-espresso-600">
            Tùy chỉnh luật phạt đi trễ, mã QR Kiosk, ngày lễ x2/x3, danh mục phụ cấp và Telegram cảnh báo.
          </p>
        </div>
        <button onClick={() => handleSave(false)} disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" /> {saving ? 'Đang lưu...' : 'Lưu tất cả cài đặt'}
        </button>
      </div>

      {/* Shop & Kiosk */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-espresso-900">
            <Shield className="w-4 h-4 text-amber-600" /> Thông tin quán & Kiosk QR động
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="label-text">Tên quán hiển thị</label>
              <input
                className="input-field"
                value={settings.shopName}
                onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Địa chỉ quán</label>
              <input
                className="input-field"
                value={settings.shopAddress}
                onChange={(e) => setSettings({ ...settings, shopAddress: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Mã PIN mở khóa Kiosk (/kiosk)</label>
              <input
                className="input-field font-mono"
                value={settings.kioskPin}
                onChange={(e) => setSettings({ ...settings, kioskPin: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Chu kỳ đổi mã QR (giây)</label>
              <input
                type="number"
                min={15}
                max={120}
                className="input-field"
                value={settings.qrStepSeconds}
                onChange={(e) => setSettings({ ...settings, qrStepSeconds: Number(e.target.value) })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-espresso-800">
            <input
              type="checkbox"
              checked={settings.requireSelfie}
              onChange={(e) => setSettings({ ...settings, requireSelfie: e.target.checked })}
            />
            Bắt buộc chụp ảnh Selfie trực tiếp khi chấm công
          </label>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="btn-secondary text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Đổi khóa bí mật QR Kiosk (vô hiệu mã cũ ngay lập tức)
          </button>
        </div>

        {/* Penalty & Attendance Rules */}
        <div className="card p-5 space-y-4">
          <div className="font-bold text-espresso-900">Quy tắc chấm công & Phạt đi trễ / về sớm</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="label-text">Ân hạn đi trễ (phút)</label>
              <input
                type="number"
                min={0}
                className="input-field"
                value={settings.lateGraceMinutes}
                onChange={(e) => setSettings({ ...settings, lateGraceMinutes: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label-text">Ân hạn về sớm (phút)</label>
              <input
                type="number"
                min={0}
                className="input-field"
                value={settings.earlyLeaveGraceMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, earlyLeaveGraceMinutes: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="label-text">Làm tròn phút công</label>
              <select
                className="input-field"
                value={settings.roundingMinutes}
                onChange={(e) => setSettings({ ...settings, roundingMinutes: Number(e.target.value) })}
              >
                <option value={1}>Chính xác từng phút</option>
                <option value={5}>Làm tròn 5 phút</option>
                <option value={10}>Làm tròn 10 phút</option>
                <option value={15}>Làm tròn 15 phút</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Hình thức phạt đi trễ / về sớm</label>
            <select
              className="input-field"
              value={settings.penaltyMode}
              onChange={(e) =>
                setSettings({ ...settings, penaltyMode: e.target.value as 'TIERED' | 'PER_MINUTE' })
              }
            >
              <option value="TIERED">Phạt cố định theo bậc (VD: 6–15p phạt 20k, &gt;15p phạt 50k)</option>
              <option value="PER_MINUTE">Phạt theo từng phút vượt quá ân hạn</option>
            </select>
          </div>

          {settings.penaltyMode === 'TIERED' ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label-text">Mức 1 tối đa (phút)</label>
                <input
                  type="number"
                  className="input-field"
                  value={settings.penaltyTier1MaxMinutes}
                  onChange={(e) =>
                    setSettings({ ...settings, penaltyTier1MaxMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="label-text">Phạt mức 1 (đ)</label>
                <input
                  type="number"
                  step={5000}
                  className="input-field"
                  value={settings.penaltyTier1Amount}
                  onChange={(e) =>
                    setSettings({ ...settings, penaltyTier1Amount: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="label-text">Phạt mức 2 (đ)</label>
                <input
                  type="number"
                  step={5000}
                  className="input-field"
                  value={settings.penaltyTier2Amount}
                  onChange={(e) =>
                    setSettings({ ...settings, penaltyTier2Amount: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="label-text">Tiền phạt mỗi phút trễ/sớm (VNĐ/phút)</label>
              <input
                type="number"
                step={500}
                className="input-field"
                value={settings.penaltyPerMinute}
                onChange={(e) => setSettings({ ...settings, penaltyPerMinute: Number(e.target.value) })}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Phạt vắng không phép (VNĐ/ca)</label>
              <input
                type="number"
                step={10000}
                className="input-field"
                value={settings.absentPenaltyAmount}
                onChange={(e) => setSettings({ ...settings, absentPenaltyAmount: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label-text">Quên Check-out sau hết ca (phút)</label>
              <input
                type="number"
                min={30}
                className="input-field"
                value={settings.missingCheckoutAfterMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, missingCheckoutAfterMinutes: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </div>

        {/* Optional GPS & Telegram */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-espresso-900">
            <MapPin className="w-4 h-4 text-emerald-600" /> Định vị GPS bổ sung (Tùy chọn)
          </div>
          <label className="flex items-center gap-2 text-sm text-espresso-800">
            <input
              type="checkbox"
              checked={settings.enableGpsCheck}
              onChange={(e) => setSettings({ ...settings, enableGpsCheck: e.target.checked })}
            />
            Bật kiểm tra thêm tọa độ GPS khi nhân viên chấm công
          </label>
          {settings.enableGpsCheck && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label-text">Vĩ độ (Lat)</label>
                  <input
                    type="number"
                    step="0.000001"
                    className="input-field"
                    value={settings.gpsLat ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, gpsLat: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                </div>
                <div>
                  <label className="label-text">Kinh độ (Lng)</label>
                  <input
                    type="number"
                    step="0.000001"
                    className="input-field"
                    value={settings.gpsLng ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, gpsLng: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                </div>
                <div>
                  <label className="label-text">Bán kính (m)</label>
                  <input
                    type="number"
                    className="input-field"
                    value={settings.gpsRadiusMeters}
                    onChange={(e) => setSettings({ ...settings, gpsRadiusMeters: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={grabMyLocation} className="btn-secondary text-xs">
                  <MapPin className="w-3.5 h-3.5" /> Lấy tọa độ vị trí hiện tại
                </button>
                <label className="flex items-center gap-2 text-xs text-espresso-700">
                  <input
                    type="checkbox"
                    checked={settings.gpsStrictMode}
                    onChange={(e) => setSettings({ ...settings, gpsStrictMode: e.target.checked })}
                  />
                  Chặn cứng nếu ngoài bán kính (bỏ tích = chỉ gắn cờ cảnh báo)
                </label>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-espresso-100 space-y-3">
            <div className="flex items-center gap-2 font-bold text-espresso-900">
              <Send className="w-4 h-4 text-sky-600" /> Cảnh báo Telegram nhóm Quản lý (Miễn phí)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label-text">Telegram Bot Token</label>
                <input
                  placeholder="123456:ABC-DEF..."
                  className="input-field font-mono text-xs"
                  value={settings.telegramBotToken}
                  onChange={(e) => setSettings({ ...settings, telegramBotToken: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Telegram Chat ID</label>
                <input
                  placeholder="-1001234567890"
                  className="input-field font-mono text-xs"
                  value={settings.telegramChatId}
                  onChange={(e) => setSettings({ ...settings, telegramChatId: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Allowance Types + Holidays */}
        <div className="space-y-5">
          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-espresso-900">
              <Gift className="w-4 h-4 text-amber-600" /> Danh mục Phụ cấp
            </div>
            <div className="space-y-1.5">
              {allowanceTypes.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl bg-cream-50 px-3 py-2 text-xs border border-espresso-100"
                >
                  <div>
                    <span className="font-bold text-espresso-900">{t.name}</span> —{' '}
                    {formatVnd(t.defaultAmount)} ({t.calcType === 'PER_SHIFT' ? 'mỗi ca làm' : 'cố định tháng'})
                  </div>
                  <button onClick={() => deleteAllowanceType(t.id)} className="text-red-600 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addAllowanceType} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
              <input
                required
                placeholder="Tên (VD: Ăn ca)"
                className="input-field text-xs sm:col-span-2"
                value={newAllowance.name}
                onChange={(e) => setNewAllowance({ ...newAllowance, name: e.target.value })}
              />
              <select
                className="input-field text-xs"
                value={newAllowance.calcType}
                onChange={(e) =>
                  setNewAllowance({
                    ...newAllowance,
                    calcType: e.target.value as 'PER_SHIFT' | 'FIXED_MONTHLY',
                  })
                }
              >
                <option value="PER_SHIFT">Theo ca</option>
                <option value="FIXED_MONTHLY">Theo tháng</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  step={5000}
                  required
                  className="input-field text-xs"
                  value={newAllowance.defaultAmount}
                  onChange={(e) =>
                    setNewAllowance({ ...newAllowance, defaultAmount: Number(e.target.value) })
                  }
                />
                <button type="submit" className="btn-primary px-3 py-2">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-espresso-900">
              <CalendarHeart className="w-4 h-4 text-rose-600" /> Ngày Lễ / Tết (nhân hệ số lương)
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {holidays.length === 0 ? (
                <p className="text-xs text-espresso-500">Chưa khai báo ngày lễ nào.</p>
              ) : (
                holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl bg-cream-50 px-3 py-2 text-xs border border-espresso-100"
                  >
                    <div>
                      <span className="font-bold text-espresso-900">{h.date}</span> — {h.name}{' '}
                      <span className="ml-1 rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 font-bold">
                        x{h.multiplier}
                      </span>
                    </div>
                    <button onClick={() => deleteHoliday(h.id)} className="text-red-600 p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={addHoliday} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
              <input
                type="date"
                required
                className="input-field text-xs"
                value={newHoliday.date}
                onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
              />
              <input
                required
                placeholder="Tên ngày lễ (VD: Tết Dương)"
                className="input-field text-xs sm:col-span-2"
                value={newHoliday.name}
                onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
              />
              <div className="flex gap-1.5">
                <select
                  className="input-field text-xs"
                  value={newHoliday.multiplier}
                  onChange={(e) => setNewHoliday({ ...newHoliday, multiplier: Number(e.target.value) })}
                >
                  <option value={1.5}>x1.5</option>
                  <option value={2}>x2.0</option>
                  <option value={3}>x3.0</option>
                </select>
                <button type="submit" className="btn-primary px-3 py-2">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
