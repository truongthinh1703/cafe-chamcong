'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calculator,
  Lock,
  Unlock,
  Download,
  QrCode,
  Printer,
  Plus,
  Trash2,
  CheckCircle2,
  X,
  Wallet,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import {
  formatMinutesToHours,
  formatVnDate,
  formatVnFullDate,
  formatVnMonth,
  formatVnd,
} from '@/lib/time';

interface PayrollSnapshot {
  month: string;
  dailyDetails: Array<{
    attendanceId: string;
    workDate: string;
    status: string;
    workedMinutes: number;
    hourlyRate: number;
    holidayName: string | null;
    multiplier: number;
    basePay: number;
    holidayBonusPay: number;
    billableLateMinutes: number;
    billableEarlyMinutes: number;
    penalty: number;
  }>;
  allowances: Array<{ name: string; calcType: string; unitAmount: number; totalAmount: number }>;
  adjustments: Array<{ id: string; type: string; amount: number; occurredDate: string; note: string }>;
}

interface PayrollItemRow {
  id: string;
  userId: string;
  month: string;
  totalShifts: number;
  totalWorkedMinutes: number;
  lateCount: number;
  lateMinutes: number;
  absentCount: number;
  missingCheckoutCount: number;
  onTimeRate: number;
  attendanceGrade: string;
  basePay: number;
  holidayBonusPay: number;
  allowancePay: number;
  bonusPay: number;
  tipPay: number;
  latePenalty: number;
  absentPenalty: number;
  otherDeduction: number;
  advanceDeduction: number;
  netPay: number;
  paymentStatus: string;
  snapshotJson: PayrollSnapshot;
  vietQrUrl: string | null;
  user: {
    id: string;
    employeeCode: string;
    fullName: string;
    position: string;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountName: string | null;
  } | null;
}

interface AdjustmentRow {
  id: string;
  userId: string;
  type: 'BONUS' | 'TIP' | 'DEDUCTION' | 'ADVANCE';
  amount: number;
  occurredDate: string;
  note: string;
  user: { fullName: string; employeeCode: string } | null;
}

const ADJ_LABELS: Record<string, { label: string; cls: string }> = {
  BONUS: { label: 'Thưởng', cls: 'bg-emerald-100 text-emerald-800' },
  TIP: { label: 'Chia Tip', cls: 'bg-sky-100 text-sky-800' },
  DEDUCTION: { label: 'Khấu trừ', cls: 'bg-red-100 text-red-800' },
  ADVANCE: { label: 'Tạm ứng', cls: 'bg-amber-100 text-amber-900' },
};

export default function AdminPayrollPage() {
  const { toast } = useToast();
  const [month, setMonth] = useState(formatVnMonth());
  const [tab, setTab] = useState<'payroll' | 'adjustments'>('payroll');
  const [shopName, setShopName] = useState('CafeTime');
  const [isLocked, setIsLocked] = useState(false);
  const [periodStatus, setPeriodStatus] = useState('DRAFT');
  const [items, setItems] = useState<PayrollItemRow[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [staffOpts, setStaffOpts] = useState<Array<{ id: string; fullName: string; employeeCode: string }>>([]);

  const [qrItem, setQrItem] = useState<PayrollItemRow | null>(null);
  const [payslipItem, setPayslipItem] = useState<PayrollItemRow | null>(null);
  const [adjForm, setAdjForm] = useState({
    userId: '',
    type: 'ADVANCE' as 'BONUS' | 'TIP' | 'DEDUCTION' | 'ADVANCE',
    amount: 200000,
    occurredDate: formatVnDate(),
    note: '',
  });

  const loadData = useCallback(async () => {
    const [pRes, aRes, sRes] = await Promise.all([
      fetch(`/api/payroll?month=${month}`, { cache: 'no-store' }),
      fetch(`/api/payroll/adjustments?month=${month}`, { cache: 'no-store' }),
      fetch('/api/staff?activeOnly=true'),
    ]);
    const [p, a, s] = await Promise.all([pRes.json(), aRes.json(), sRes.json()]);
    setShopName(p.shopName || 'CafeTime');
    setIsLocked(Boolean(p.isLocked));
    setPeriodStatus(p.period?.status || 'DRAFT');
    setItems(p.items || []);
    setAdjustments(a.adjustments || []);
    const list = (s.staff || []).filter((u: { role: string }) => u.role !== 'ADMIN');
    setStaffOpts(list);
    setAdjForm((prev) => ({ ...prev, userId: prev.userId || list[0]?.id || '' }));
  }, [month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const runAction = async (action: 'CALCULATE' | 'APPROVE' | 'REOPEN' | 'MARK_PAID', itemId?: string) => {
    if (
      action === 'APPROVE' &&
      !window.confirm(
        `Chốt kỳ lương tháng ${month}? Dữ liệu lương sẽ được khóa cố định và gửi phiếu lương tới toàn bộ nhân viên.`
      )
    ) {
      return;
    }
    const res = await fetch('/api/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, month, itemId }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Thao tác thất bại.', 'error');
      return;
    }
    toast(
      action === 'APPROVE'
        ? `Đã chốt kỳ lương tháng ${month} và gửi phiếu lương cho nhân viên!`
        : action === 'MARK_PAID'
        ? 'Đã đánh dấu thanh toán thành công!'
        : action === 'REOPEN'
        ? 'Đã mở lại kỳ lương để chỉnh sửa.'
        : 'Đã cập nhật tính lương mới nhất!',
      'success'
    );
    if (action === 'MARK_PAID') setQrItem(null);
    void loadData();
  };

  const addAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/payroll/adjustments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...adjForm,
        month,
        amount: Number(adjForm.amount),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không thêm được khoản điều chỉnh.', 'error');
      return;
    }
    toast('Đã ghi nhận khoản điều chỉnh lương!', 'success');
    setAdjForm({ ...adjForm, note: '' });
    void loadData();
  };

  const removeAdjustment = async (id: string) => {
    const res = await fetch(`/api/payroll/adjustments/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json();
      toast(d.error || 'Không thể xóa.', 'error');
      return;
    }
    toast('Đã xóa khoản điều chỉnh.', 'info');
    void loadData();
  };

  const sumBaseAndHoliday = items.reduce((s, x) => s + x.basePay + x.holidayBonusPay, 0);
  const sumAllowAndBonus = items.reduce((s, x) => s + x.allowancePay + x.bonusPay + x.tipPay, 0);
  const sumDeductions = items.reduce(
    (s, x) => s + x.latePenalty + x.absentPenalty + x.otherDeduction + x.advanceDeduction,
    0
  );
  const sumNet = items.reduce((s, x) => s + x.netPay, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-espresso-950">Bảng lương & Chi trả VietQR</h1>
            <StatusBadge kind="payroll" value={periodStatus} />
          </div>
          <p className="text-sm text-espresso-600">
            Tính lương tự động theo giờ, phụ cấp, thưởng/tip, phạt đi trễ, tạm ứng, chốt lương & xuất Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            className="input-field w-auto py-2 text-xs font-bold"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          {!isLocked ? (
            <>
              <button onClick={() => runAction('CALCULATE')} className="btn-secondary text-xs">
                <Calculator className="w-4 h-4" /> Tính lại lương
              </button>
              <button onClick={() => runAction('APPROVE')} className="btn-primary text-xs">
                <Lock className="w-4 h-4" /> Chốt kỳ lương
              </button>
            </>
          ) : (
            periodStatus === 'APPROVED' && (
              <button onClick={() => runAction('REOPEN')} className="btn-secondary text-xs">
                <Unlock className="w-4 h-4" /> Mở lại chỉnh sửa
              </button>
            )
          )}
          <a
            href={`/api/payroll/export?month=${month}`}
            className="btn-secondary text-xs border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
          >
            <Download className="w-4 h-4" /> Xuất Excel (.xlsx)
          </a>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="card p-4">
          <div className="text-xs text-espresso-500 font-semibold">Lương giờ + Lễ/Tết</div>
          <div className="text-lg font-extrabold text-espresso-950 mt-1">
            {formatVnd(sumBaseAndHoliday)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-espresso-500 font-semibold">Phụ cấp + Thưởng / Tip</div>
          <div className="text-lg font-extrabold text-emerald-700 mt-1">
            +{formatVnd(sumAllowAndBonus)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-espresso-500 font-semibold">Tổng Phạt & Tạm ứng</div>
          <div className="text-lg font-extrabold text-red-700 mt-1">
            -{formatVnd(sumDeductions)}
          </div>
        </div>
        <div className="card p-4 bg-espresso-950 text-white border-espresso-900">
          <div className="text-xs text-amber-200 font-semibold flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Tổng Thực lĩnh phải chi
          </div>
          <div className="text-xl font-extrabold text-amber-300 mt-1">{formatVnd(sumNet)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-espresso-100/80 p-1 rounded-xl w-fit no-print">
        <button
          onClick={() => setTab('payroll')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'payroll' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
          }`}
        >
          Bảng lương ({items.length} NV)
        </button>
        <button
          onClick={() => setTab('adjustments')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'adjustments' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
          }`}
        >
          Thưởng / Tip / Phạt / Tạm ứng ({adjustments.length})
        </button>
      </div>

      {/* TAB 1: PAYROLL TABLE */}
      {tab === 'payroll' && (
        <div className="card overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-cream-100 text-espresso-700 uppercase">
                <tr>
                  <th className="px-3.5 py-3 text-left">Nhân viên</th>
                  <th className="px-3 py-3 text-right">Ca / Giờ</th>
                  <th className="px-3 py-3 text-right">Lương giờ + Lễ</th>
                  <th className="px-3 py-3 text-right">Phụ cấp + Thưởng/Tip</th>
                  <th className="px-3 py-3 text-right">Phạt & Khấu trừ</th>
                  <th className="px-3 py-3 text-right">Tạm ứng</th>
                  <th className="px-3.5 py-3 text-right">Thực lĩnh</th>
                  <th className="px-3 py-3 text-center">TT</th>
                  <th className="px-3.5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {items.map((it) => {
                  const totalPenAndDed = it.latePenalty + it.absentPenalty + it.otherDeduction;
                  return (
                    <tr key={it.id} className="hover:bg-cream-50/80">
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-espresso-950 text-sm">
                          {it.user?.fullName || 'Nhân viên'}
                        </div>
                        <div className="text-[11px] text-espresso-500 flex items-center gap-1.5 mt-0.5">
                          <span>{it.user?.position}</span>
                          <StatusBadge kind="grade" value={it.attendanceGrade} />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-bold text-espresso-900">
                          {formatMinutesToHours(it.totalWorkedMinutes)}
                        </div>
                        <div className="text-espresso-500">{it.totalShifts} ca</div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold text-espresso-900">
                          {formatVnd(it.basePay + it.holidayBonusPay)}
                        </div>
                        {it.holidayBonusPay > 0 && (
                          <div className="text-[11px] text-rose-700">
                            Lễ +{formatVnd(it.holidayBonusPay)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right text-emerald-700 font-semibold whitespace-nowrap">
                        +{formatVnd(it.allowancePay + it.bonusPay + it.tipPay)}
                      </td>
                      <td className="px-3 py-3 text-right text-red-700 font-semibold whitespace-nowrap">
                        {totalPenAndDed > 0 ? `-${formatVnd(totalPenAndDed)}` : '0đ'}
                      </td>
                      <td className="px-3 py-3 text-right text-amber-800 font-semibold whitespace-nowrap">
                        {it.advanceDeduction > 0 ? `-${formatVnd(it.advanceDeduction)}` : '0đ'}
                      </td>
                      <td className="px-3.5 py-3 text-right font-extrabold text-sm text-espresso-950 whitespace-nowrap">
                        {formatVnd(it.netPay)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <StatusBadge kind="payroll" value={it.paymentStatus} />
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => setPayslipItem(it)}
                          className="p-2 rounded-lg text-espresso-700 hover:bg-cream-100"
                          title="Xem & In Phiếu lương"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setQrItem(it)}
                          className="p-2 rounded-lg text-amber-700 hover:bg-amber-50"
                          title="Mã VietQR chuyển khoản"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ADJUSTMENTS (BONUS / TIP / DEDUCTION / ADVANCE) */}
      {tab === 'adjustments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 no-print">
          <div className="card p-5 space-y-4">
            <h2 className="font-bold text-espresso-950">Ghi nhận Thưởng / Tip / Phạt / Tạm ứng</h2>
            {isLocked ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                Kỳ lương tháng {month} đã chốt. Mở lại kỳ lương nếu cần thêm khoản điều chỉnh.
              </p>
            ) : (
              <form onSubmit={addAdjustment} className="space-y-3">
                <div>
                  <label className="label-text">Nhân viên</label>
                  <select
                    required
                    className="input-field"
                    value={adjForm.userId}
                    onChange={(e) => setAdjForm({ ...adjForm, userId: e.target.value })}
                  >
                    {staffOpts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label-text">Loại khoản</label>
                    <select
                      className="input-field"
                      value={adjForm.type}
                      onChange={(e) =>
                        setAdjForm({
                          ...adjForm,
                          type: e.target.value as 'BONUS' | 'TIP' | 'DEDUCTION' | 'ADVANCE',
                        })
                      }
                    >
                      <option value="ADVANCE">Tạm ứng lương (-)</option>
                      <option value="BONUS">Thưởng (+)</option>
                      <option value="TIP">Chia Tip (+)</option>
                      <option value="DEDUCTION">Phạt / Khấu trừ khác (-)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label-text">Số tiền (VNĐ)</label>
                    <input
                      type="number"
                      min={1000}
                      step={1}
                      required
                      className="input-field font-bold"
                      value={adjForm.amount === 0 ? '' : adjForm.amount}
                      onChange={(e) =>
                        setAdjForm({
                          ...adjForm,
                          amount: e.target.value === '' ? 0 : Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="label-text">Ngày phát sinh</label>
                  <input
                    type="date"
                    required
                    className="input-field"
                    value={adjForm.occurredDate}
                    onChange={(e) => setAdjForm({ ...adjForm, occurredDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label-text">Ghi chú / Lý do *</label>
                  <input
                    required
                    placeholder="VD: Ứng lương giữa tháng / Chia tip tuần 2..."
                    className="input-field"
                    value={adjForm.note}
                    onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-primary w-full">
                  <Plus className="w-4 h-4" /> Ghi nhận vào kỳ {month}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-2 card p-5 space-y-3">
            <h2 className="font-bold text-espresso-950">Danh sách phát sinh tháng {month}</h2>
            {adjustments.length === 0 ? (
              <p className="text-sm text-espresso-500 py-8 text-center">
                Chưa có khoản thưởng, tip, phạt hay tạm ứng nào trong tháng này.
              </p>
            ) : (
              <div className="space-y-2">
                {adjustments.map((a) => {
                  const badge = ADJ_LABELS[a.type] || { label: a.type, cls: 'bg-gray-100' };
                  const isPlus = a.type === 'BONUS' || a.type === 'TIP';
                  return (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl bg-cream-50 border border-espresso-100 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-espresso-950 text-sm">
                            {a.user?.fullName}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-espresso-600 mt-0.5">
                          {formatVnFullDate(a.occurredDate)} • {a.note}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-extrabold text-sm ${
                            isPlus ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {isPlus ? '+' : '-'}
                          {formatVnd(a.amount)}
                        </span>
                        {!isLocked && (
                          <button
                            onClick={() => removeAdjustment(a.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VietQR Modal */}
      {qrItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 no-print">
          <div className="card w-full max-w-sm p-5 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-espresso-950">
                Chuyển khoản VietQR — {qrItem.user?.fullName}
              </h3>
              <button onClick={() => setQrItem(null)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>

            {qrItem.vietQrUrl ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-espresso-200 p-2 bg-white">
                  <img src={qrItem.vietQrUrl} alt="VietQR" className="w-full rounded-xl" />
                </div>
                <div className="text-xs text-espresso-600">
                  {qrItem.user?.bankName} • <strong>{qrItem.user?.bankAccountNumber}</strong>
                  <div className="text-base font-extrabold text-espresso-950 mt-1">
                    {formatVnd(qrItem.netPay)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                Nhân viên này chưa cập nhật số tài khoản ngân hàng (hoặc thực lĩnh = 0đ). Vào mục{' '}
                <strong>Nhân viên</strong> để điền ngân hàng + STK.
              </div>
            )}

            {isLocked && qrItem.paymentStatus !== 'PAID' && (
              <button
                onClick={() => runAction('MARK_PAID', qrItem.id)}
                className="btn-primary w-full bg-emerald-700 hover:bg-emerald-800"
              >
                <CheckCircle2 className="w-4 h-4" /> Xác nhận đã chuyển khoản xong
              </button>
            )}
            {!isLocked && (
              <p className="text-[11px] text-espresso-500">
                Hãy bấm <strong>Chốt kỳ lương</strong> trước khi xác nhận đã chuyển khoản.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Printable Payslip Modal */}
      {payslipItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="card w-full max-w-xl p-6 my-8 space-y-4">
            <div className="flex items-start justify-between border-b border-espresso-200 pb-3">
              <div>
                <div className="text-xs font-bold uppercase text-amber-700">{shopName}</div>
                <h2 className="text-lg font-extrabold text-espresso-950">
                  PHIẾU LƯƠNG THÁNG {payslipItem.month}
                </h2>
                <p className="text-xs text-espresso-600">
                  {payslipItem.user?.fullName} ({payslipItem.user?.employeeCode}) •{' '}
                  {payslipItem.user?.position}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button onClick={() => window.print()} className="btn-primary text-xs py-1.5">
                  <Printer className="w-3.5 h-3.5" /> In / Lưu PDF
                </button>
                <button onClick={() => setPayslipItem(null)} className="p-1.5">
                  <X className="w-5 h-5 text-espresso-500" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-cream-50 rounded-xl p-3 text-xs">
              <div>
                <div className="text-espresso-500">Tổng công</div>
                <div className="font-bold text-espresso-950">
                  {payslipItem.totalShifts} ca ({formatMinutesToHours(payslipItem.totalWorkedMinutes)})
                </div>
              </div>
              <div>
                <div className="text-espresso-500">Đi trễ / Vắng</div>
                <div className="font-bold text-amber-800">
                  {payslipItem.lateCount} trễ / {payslipItem.absentCount} vắng
                </div>
              </div>
              <div>
                <div className="text-espresso-500">Chuyên cần</div>
                <div className="font-bold text-emerald-700">{payslipItem.onTimeRate}%</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="font-bold uppercase text-emerald-800 border-b border-emerald-200 pb-1">
                  1. Thu nhập
                </div>
                <div className="flex justify-between">
                  <span>Lương theo giờ công</span>
                  <strong>{formatVnd(payslipItem.basePay)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Phụ cấp ngày Lễ/Tết</span>
                  <strong>{formatVnd(payslipItem.holidayBonusPay)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Phụ cấp (ăn ca/gửi xe...)</span>
                  <strong>{formatVnd(payslipItem.allowancePay)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Thưởng</span>
                  <strong>{formatVnd(payslipItem.bonusPay)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Chia Tip</span>
                  <strong>{formatVnd(payslipItem.tipPay)}</strong>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold uppercase text-red-800 border-b border-red-200 pb-1">
                  2. Khấu trừ & Tạm ứng
                </div>
                <div className="flex justify-between">
                  <span>Phạt đi trễ / về sớm</span>
                  <strong className="text-red-700">-{formatVnd(payslipItem.latePenalty)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Phạt vắng không phép</span>
                  <strong className="text-red-700">-{formatVnd(payslipItem.absentPenalty)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Khấu trừ khác</span>
                  <strong className="text-red-700">-{formatVnd(payslipItem.otherDeduction)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Tạm ứng đã nhận</span>
                  <strong className="text-amber-800">-{formatVnd(payslipItem.advanceDeduction)}</strong>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-espresso-950 text-white p-4 flex items-center justify-between">
              <span className="font-bold text-sm">TỔNG THỰC LĨNH</span>
              <span className="text-xl font-extrabold text-amber-300">
                {formatVnd(payslipItem.netPay)}
              </span>
            </div>

            {payslipItem.snapshotJson?.dailyDetails?.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                <div className="text-xs font-bold text-espresso-700">Chi tiết công theo ngày:</div>
                {payslipItem.snapshotJson.dailyDetails.map((d) => (
                  <div
                    key={d.attendanceId}
                    className="flex items-center justify-between text-[11px] border-b border-espresso-100 py-1"
                  >
                    <span>
                      {formatVnFullDate(d.workDate)} • {formatMinutesToHours(d.workedMinutes)} @{' '}
                      {formatVnd(d.hourlyRate)}/h
                      {d.holidayName && ` (${d.holidayName} x${d.multiplier})`}
                    </span>
                    <span className="font-bold">
                      {formatVnd(d.basePay + d.holidayBonusPay)}
                      {d.penalty > 0 && (
                        <span className="text-red-600 ml-1">(-{formatVnd(d.penalty)})</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
