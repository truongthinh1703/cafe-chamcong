'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  History,
  Gift,
  KeyRound,
  X,
  Plus,
  Trash2,
  Building2,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { formatVnd, formatVnDate } from '@/lib/time';
import { VIETNAM_BANKS } from '@/lib/banks';

interface StaffItem {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  role: 'ADMIN' | 'MANAGER' | 'STAFF';
  position: string;
  hourlyRate: number;
  bankBin: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  isActive: boolean;
  hiredAt: string;
  wageHistory: Array<{ id: string; hourlyRate: number; effectiveFrom: string; note: string | null }>;
  allowances: Array<{
    id: string;
    allowanceTypeId: string;
    allowanceName: string;
    calcType: string;
    amount: number;
    effectiveFrom: string;
    effectiveTo: string | null;
  }>;
}

interface AllowanceType {
  id: string;
  name: string;
  calcType: string;
  defaultAmount: number;
}

const POSITIONS = ['Pha chế', 'Phục vụ', 'Thu ngân', 'Bếp bánh', 'Trưởng ca', 'Quản lý', 'Chủ quán'];

export default function AdminStaffPage() {
  const { toast } = useToast();
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [allowanceTypes, setAllowanceTypes] = useState<AllowanceType[]>([]);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffItem | null>(null);
  const [form, setForm] = useState({
    employeeCode: '',
    fullName: '',
    phone: '',
    password: '',
    role: 'STAFF' as 'ADMIN' | 'MANAGER' | 'STAFF',
    position: 'Phục vụ',
    hourlyRate: 25000,
    wageEffectiveFrom: formatVnDate(),
    wageNote: '',
    bankBin: '',
    bankName: '',
    bankAccountNumber: '',
    bankAccountName: '',
    isActive: true,
  });

  const [detailTarget, setDetailTarget] = useState<StaffItem | null>(null);
  const [assignForm, setAssignForm] = useState({
    allowanceTypeId: '',
    amount: 0,
    effectiveFrom: formatVnDate(),
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([fetch('/api/staff'), fetch('/api/allowances')]);
      const sData = await sRes.json();
      const aData = await aRes.json();
      setStaff(sData.staff || []);
      setAllowanceTypes(aData.allowanceTypes || []);
      if (detailTarget) {
        const updated = (sData.staff || []).find((x: StaffItem) => x.id === detailTarget.id);
        if (updated) setDetailTarget(updated);
      }
    } finally {
      setLoading(false);
    }
  }, [detailTarget?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      employeeCode: '',
      fullName: '',
      phone: '',
      password: '',
      role: 'STAFF',
      position: 'Phục vụ',
      hourlyRate: 25000,
      wageEffectiveFrom: formatVnDate(),
      wageNote: '',
      bankBin: '',
      bankName: '',
      bankAccountNumber: '',
      bankAccountName: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (item: StaffItem) => {
    setEditing(item);
    setForm({
      employeeCode: item.employeeCode,
      fullName: item.fullName,
      phone: item.phone,
      password: '',
      role: item.role,
      position: item.position,
      hourlyRate: item.hourlyRate,
      wageEffectiveFrom: formatVnDate(),
      wageNote: '',
      bankBin: item.bankBin || '',
      bankName: item.bankName || '',
      bankAccountNumber: item.bankAccountNumber || '',
      bankAccountName: item.bankAccountName || '',
      isActive: item.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const bank = VIETNAM_BANKS.find((b) => b.bin === form.bankBin);
    const payload = {
      ...form,
      hourlyRate: Number(form.hourlyRate),
      bankBin: form.bankBin || null,
      bankName: bank ? bank.name : form.bankName || null,
      bankAccountNumber: form.bankAccountNumber || null,
      bankAccountName: form.bankAccountName || null,
    };

    const url = editing ? `/api/staff/${editing.id}` : '/api/staff';
    const method = editing ? 'PATCH' : 'POST';
    const body = editing
      ? {
          fullName: payload.fullName,
          phone: payload.phone,
          role: payload.role,
          position: payload.position,
          hourlyRate: payload.hourlyRate,
          wageEffectiveFrom: payload.wageEffectiveFrom,
          wageNote: payload.wageNote || undefined,
          bankBin: payload.bankBin,
          bankName: payload.bankName,
          bankAccountNumber: payload.bankAccountNumber,
          bankAccountName: payload.bankAccountName,
          isActive: payload.isActive,
          ...(payload.password ? { newPassword: payload.password } : {}),
        }
      : {
          employeeCode: payload.employeeCode || undefined,
          fullName: payload.fullName,
          phone: payload.phone,
          password: payload.password || '123456',
          role: payload.role,
          position: payload.position,
          hourlyRate: payload.hourlyRate,
          bankBin: payload.bankBin,
          bankName: payload.bankName,
          bankAccountNumber: payload.bankAccountNumber,
          bankAccountName: payload.bankAccountName,
        };

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || 'Lưu thông tin thất bại.', 'error');
      return;
    }
    toast(editing ? 'Đã cập nhật nhân viên!' : 'Đã thêm nhân viên mới!', 'success');
    setModalOpen(false);
    void loadData();
  };

  const handleAssignAllowance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTarget || !assignForm.allowanceTypeId) return;
    const res = await fetch('/api/allowances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'ASSIGN',
        userId: detailTarget.id,
        allowanceTypeId: assignForm.allowanceTypeId,
        amount: Number(assignForm.amount),
        effectiveFrom: assignForm.effectiveFrom,
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      toast(d.error || 'Không thể gán phụ cấp.', 'error');
      return;
    }
    toast('Đã gán phụ cấp cho nhân viên!', 'success');
    setAssignForm({ allowanceTypeId: '', amount: 0, effectiveFrom: formatVnDate() });
    void loadData();
  };

  const removeAllowance = async (id: string) => {
    await fetch(`/api/allowances/${id}?kind=assign`, { method: 'DELETE' });
    toast('Đã gỡ phụ cấp.', 'info');
    void loadData();
  };

  const filtered = staff.filter((s) => {
    if (!showInactive && !s.isActive) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.employeeCode.toLowerCase().includes(q) ||
      s.phone.includes(q) ||
      s.position.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950">Quản lý Nhân viên & Mức lương</h1>
          <p className="text-sm text-espresso-600">
            Cài đặt đơn giá giờ, lịch sử tăng lương, phụ cấp và tài khoản ngân hàng VietQR.
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <UserPlus className="w-4 h-4" /> Thêm nhân viên
        </button>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-espresso-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Tìm theo tên, mã NV, SĐT, vị trí..."
            className="input-field pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-espresso-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="rounded border-espresso-300"
          />
          Hiển thị cả nhân viên đã nghỉ việc
        </label>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-cream-100 text-espresso-700 text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Nhân viên</th>
                <th className="px-4 py-3 text-left">Vai trò / Vị trí</th>
                <th className="px-4 py-3 text-right">Lương giờ</th>
                <th className="px-4 py-3 text-left">Phụ cấp</th>
                <th className="px-4 py-3 text-left">Ngân hàng VietQR</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-espresso-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-espresso-500">
                    Đang tải danh sách nhân viên...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-espresso-500">
                    Chưa có nhân viên nào phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className={!s.isActive ? 'opacity-55 bg-slate-50' : 'hover:bg-cream-50/70'}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-espresso-950 flex items-center gap-2">
                        <span>{s.fullName}</span>
                        {!s.isActive && (
                          <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                            Đã nghỉ
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-espresso-500">
                        {s.employeeCode} • {s.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-espresso-900">{s.position}</div>
                      <div className="text-xs text-espresso-500">
                        {s.role === 'ADMIN' ? 'Chủ quán' : s.role === 'MANAGER' ? 'Quản lý' : 'Nhân viên'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-espresso-900">
                      {formatVnd(s.hourlyRate)}/h
                    </td>
                    <td className="px-4 py-3">
                      {s.allowances.length === 0 ? (
                        <span className="text-xs text-espresso-400">Chưa gán</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {s.allowances.map((a) => (
                            <span
                              key={a.id}
                              className="text-xs bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-full"
                            >
                              {a.allowanceName}: {formatVnd(a.amount)}
                              {a.calcType === 'PER_SHIFT' ? '/ca' : '/th'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-espresso-600">
                      {s.bankAccountNumber ? (
                        <div>
                          <div className="font-semibold text-espresso-900">{s.bankName || s.bankBin}</div>
                          <div>{s.bankAccountNumber}</div>
                        </div>
                      ) : (
                        <span className="text-espresso-400">Chưa cập nhật</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => setDetailTarget(s)}
                        className="p-2 rounded-lg text-espresso-700 hover:bg-cream-100"
                        title="Lịch sử lương & Phụ cấp"
                      >
                        <Gift className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openEdit(s)}
                        className="p-2 rounded-lg text-espresso-700 hover:bg-cream-100"
                        title="Chỉnh sửa"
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

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card w-full max-w-xl p-6 my-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-espresso-950">
                {editing ? `Sửa nhân viên: ${editing.fullName}` : 'Thêm nhân viên mới'}
              </h2>
              <button onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Họ và tên *</label>
                  <input
                    required
                    className="input-field"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text">Số điện thoại (đăng nhập) *</label>
                  <input
                    required
                    className="input-field"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                {!editing && (
                  <div>
                    <label className="label-text">Mã nhân viên (để trống tự tạo)</label>
                    <input
                      placeholder="VD: NV007"
                      className="input-field"
                      value={form.employeeCode}
                      onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                    />
                  </div>
                )}
                <div>
                  <label className="label-text">
                    {editing ? 'Đặt lại mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu mặc định (123456)'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-espresso-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      placeholder={editing ? '••••••••' : '123456'}
                      className="input-field pl-9"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label-text">Vai trò hệ thống</label>
                  <select
                    className="input-field"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as 'ADMIN' | 'MANAGER' | 'STAFF' })}
                  >
                    <option value="STAFF">Nhân viên (Staff)</option>
                    <option value="MANAGER">Quản lý ca (Manager)</option>
                    <option value="ADMIN">Chủ quán (Admin)</option>
                  </select>
                </div>
                <div>
                  <label className="label-text">Vị trí công việc</label>
                  <select
                    className="input-field"
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                  >
                    {POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-text">Mức lương theo giờ (VNĐ/giờ) *</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    className="input-field font-semibold"
                    value={form.hourlyRate}
                    onChange={(e) => setForm({ ...form, hourlyRate: Number(e.target.value) })}
                  />
                </div>
                {editing && form.hourlyRate !== editing.hourlyRate && (
                  <div>
                    <label className="label-text">Áp dụng mức lương mới từ ngày</label>
                    <input
                      type="date"
                      className="input-field"
                      value={form.wageEffectiveFrom}
                      onChange={(e) => setForm({ ...form, wageEffectiveFrom: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-espresso-100">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-espresso-700 mb-3">
                  <Building2 className="w-4 h-4" /> Tài khoản Ngân hàng (để tạo mã VietQR trả lương)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="label-text">Ngân hàng</label>
                    <select
                      className="input-field"
                      value={form.bankBin}
                      onChange={(e) => setForm({ ...form, bankBin: e.target.value })}
                    >
                      <option value="">-- Chọn ngân hàng --</option>
                      {VIETNAM_BANKS.map((b) => (
                        <option key={b.bin} value={b.bin}>
                          {b.shortName} - {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label-text">Số tài khoản</label>
                    <input
                      placeholder="VD: 0123456789"
                      className="input-field"
                      value={form.bankAccountNumber}
                      onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label-text">Tên chủ TK (không dấu)</label>
                    <input
                      placeholder="VD: NGUYEN VAN A"
                      className="input-field"
                      value={form.bankAccountName}
                      onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {editing && (
                <label className="flex items-center gap-2 text-sm text-espresso-800 pt-1">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Tài khoản đang hoạt động (bỏ tích nếu nhân viên đã nghỉ việc — giữ nguyên lịch sử lương cũ)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-espresso-100">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Hủy
                </button>
                <button type="submit" className="btn-primary">
                  {editing ? 'Lưu thay đổi' : 'Tạo nhân viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Wage History & Allowances Drawer/Modal */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card w-full max-w-lg p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-lg text-espresso-950">{detailTarget.fullName}</h2>
                <p className="text-xs text-espresso-500">
                  {detailTarget.employeeCode} • {detailTarget.position} • Hiện tại:{' '}
                  <strong>{formatVnd(detailTarget.hourlyRate)}/h</strong>
                </p>
              </div>
              <button onClick={() => setDetailTarget(null)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>

            {/* Allowances */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-espresso-900">
                <Gift className="w-4 h-4 text-amber-600" /> Phụ cấp đang hưởng
              </div>
              {detailTarget.allowances.length === 0 ? (
                <p className="text-xs text-espresso-500">Chưa có phụ cấp nào.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailTarget.allowances.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl bg-cream-50 border border-espresso-100 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-espresso-900">{a.allowanceName}</span>:{' '}
                        <strong>{formatVnd(a.amount)}</strong>{' '}
                        ({a.calcType === 'PER_SHIFT' ? 'theo mỗi ca làm' : 'cố định tháng'})
                        <div className="text-espresso-500">Từ {a.effectiveFrom}</div>
                      </div>
                      <button
                        onClick={() => removeAllowance(a.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAssignAllowance} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                <select
                  required
                  className="input-field text-xs"
                  value={assignForm.allowanceTypeId}
                  onChange={(e) => {
                    const found = allowanceTypes.find((t) => t.id === e.target.value);
                    setAssignForm({
                      ...assignForm,
                      allowanceTypeId: e.target.value,
                      amount: found ? found.defaultAmount : 0,
                    });
                  }}
                >
                  <option value="">-- Chọn loại phụ cấp --</option>
                  {allowanceTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  required
                  placeholder="Số tiền"
                  className="input-field text-xs"
                  value={assignForm.amount}
                  onChange={(e) => setAssignForm({ ...assignForm, amount: Number(e.target.value) })}
                />
                <button type="submit" className="btn-primary text-xs py-2">
                  <Plus className="w-3.5 h-3.5" /> Gán phụ cấp
                </button>
              </form>
            </div>

            {/* Wage history */}
            <div className="space-y-2 pt-3 border-t border-espresso-100">
              <div className="flex items-center gap-2 font-bold text-sm text-espresso-900">
                <History className="w-4 h-4 text-espresso-600" /> Lịch sử mức lương giờ
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {detailTarget.wageHistory.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between text-xs rounded-xl bg-cream-50 px-3 py-2 border border-espresso-100"
                  >
                    <div>
                      <span className="font-bold text-espresso-900">{formatVnd(w.hourlyRate)}/h</span>
                      <span className="text-espresso-500 ml-2">{w.note || ''}</span>
                    </div>
                    <span className="text-espresso-600 font-medium">Từ {w.effectiveFrom}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
