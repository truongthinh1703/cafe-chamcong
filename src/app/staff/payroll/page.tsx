'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Printer, Wallet, CalendarCheck } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  formatMinutesToHours,
  formatVnFullDate,
  formatVnMonth,
  formatVnd,
} from '@/lib/time';

interface DailyDetail {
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
}

interface StaffPayrollItem {
  month: string;
  totalShifts: number;
  totalWorkedMinutes: number;
  lateCount: number;
  lateMinutes: number;
  absentCount: number;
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
  snapshotJson: {
    dailyDetails: DailyDetail[];
    allowances: Array<{ name: string; totalAmount: number }>;
    adjustments: Array<{ id: string; type: string; amount: number; occurredDate: string; note: string }>;
  };
}

export default function StaffPayrollPage() {
  const [month, setMonth] = useState(formatVnMonth());
  const [isLocked, setIsLocked] = useState(false);
  const [item, setItem] = useState<StaffPayrollItem | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/payroll?month=${month}`, { cache: 'no-store' });
      const d = await res.json();
      setIsLocked(Boolean(d.isLocked));
      setItem((d.items || [])[0] || null);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 no-print">
        <input
          type="month"
          className="input-field w-auto py-2 text-xs font-bold"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
        <button onClick={() => window.print()} className="btn-secondary text-xs py-2">
          <Printer className="w-3.5 h-3.5" /> In / Lưu PDF
        </button>
      </div>

      {loading ? (
        <div className="card p-8 text-center text-sm text-espresso-500">Đang tính bảng lương...</div>
      ) : !item ? (
        <div className="card p-8 text-center text-sm text-espresso-500">
          Chưa có dữ liệu công/lương tháng {month}.
        </div>
      ) : (
        <>
          {/* Net Pay Hero */}
          <div className="rounded-3xl bg-espresso-950 text-white p-5 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                {isLocked ? `PHIẾU LƯƠNG CHÍNH THỨC (${month})` : `LƯƠNG TẠM TÍNH (${month})`}
              </span>
              <StatusBadge kind="payroll" value={isLocked ? item.paymentStatus : 'DRAFT'} />
            </div>
            <div className="text-3xl font-extrabold text-amber-300">{formatVnd(item.netPay)}</div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center text-xs">
              <div>
                <div className="text-espresso-300">Số ca / Giờ</div>
                <div className="font-bold mt-0.5">
                  {item.totalShifts} ca ({formatMinutesToHours(item.totalWorkedMinutes)})
                </div>
              </div>
              <div>
                <div className="text-espresso-300">Đúng giờ</div>
                <div className="font-bold text-emerald-300 mt-0.5">{item.onTimeRate}%</div>
              </div>
              <div>
                <div className="text-espresso-300">Xếp loại</div>
                <div className="mt-0.5">
                  <StatusBadge kind="grade" value={item.attendanceGrade} />
                </div>
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="card p-4 space-y-3 text-xs">
            <div className="font-bold text-sm text-emerald-800 border-b border-emerald-100 pb-1.5">
              Thu nhập
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Lương giờ công</span>
                <strong className="text-espresso-950">{formatVnd(item.basePay)}</strong>
              </div>
              {item.holidayBonusPay > 0 && (
                <div className="flex justify-between text-rose-700">
                  <span>Phụ cấp nhân hệ số Lễ/Tết</span>
                  <strong>+{formatVnd(item.holidayBonusPay)}</strong>
                </div>
              )}
              <div className="flex justify-between">
                <span>Phụ cấp</span>
                <strong>+{formatVnd(item.allowancePay)}</strong>
              </div>
              {item.snapshotJson?.allowances?.map((a, idx) => (
                <div key={idx} className="flex justify-between text-[11px] text-espresso-500 pl-3">
                  <span>• {a.name}</span>
                  <span>{formatVnd(a.totalAmount)}</span>
                </div>
              ))}
              <div className="flex justify-between">
                <span>Thưởng</span>
                <strong>+{formatVnd(item.bonusPay)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Chia Tip</span>
                <strong>+{formatVnd(item.tipPay)}</strong>
              </div>
            </div>

            <div className="font-bold text-sm text-red-800 border-b border-red-100 pb-1.5 pt-2">
              Khấu trừ & Tạm ứng
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Phạt đi trễ / về sớm ({item.lateCount} lần)</span>
                <strong className="text-red-700">-{formatVnd(item.latePenalty)}</strong>
              </div>
              {item.absentPenalty > 0 && (
                <div className="flex justify-between">
                  <span>Phạt vắng không phép ({item.absentCount} ca)</span>
                  <strong className="text-red-700">-{formatVnd(item.absentPenalty)}</strong>
                </div>
              )}
              {item.otherDeduction > 0 && (
                <div className="flex justify-between">
                  <span>Khấu trừ khác</span>
                  <strong className="text-red-700">-{formatVnd(item.otherDeduction)}</strong>
                </div>
              )}
              {item.advanceDeduction > 0 && (
                <div className="flex justify-between">
                  <span>Tạm ứng lương đã nhận</span>
                  <strong className="text-amber-800">-{formatVnd(item.advanceDeduction)}</strong>
                </div>
              )}
            </div>

            {item.snapshotJson?.adjustments?.length > 0 && (
              <div className="pt-2 border-t border-espresso-100 space-y-1">
                <div className="font-bold text-espresso-700">Chi tiết Thưởng / Tip / Tạm ứng:</div>
                {item.snapshotJson.adjustments.map((adj) => (
                  <div key={adj.id} className="flex justify-between text-[11px] text-espresso-600">
                    <span>
                      {formatVnFullDate(adj.occurredDate)} — {adj.note}
                    </span>
                    <span className="font-bold">{formatVnd(adj.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Daily Timesheet Breakdown */}
          <div className="card p-4 space-y-3">
            <h2 className="font-bold text-sm text-espresso-950 flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-amber-600" /> Bảng công chi tiết từng ngày
            </h2>
            {!item.snapshotJson?.dailyDetails?.length ? (
              <p className="text-xs text-espresso-500 text-center py-4">Chưa có ca làm nào tháng này.</p>
            ) : (
              <div className="space-y-2">
                {item.snapshotJson.dailyDetails.map((d) => (
                  <div
                    key={d.attendanceId}
                    className="rounded-xl bg-cream-50 border border-espresso-100 px-3 py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-espresso-950 flex items-center gap-1.5">
                        {formatVnFullDate(d.workDate)}
                        <StatusBadge kind="attendance" value={d.status} />
                      </div>
                      <div className="text-[11px] text-espresso-600 mt-0.5">
                        {formatMinutesToHours(d.workedMinutes)} × {formatVnd(d.hourlyRate)}/h
                        {d.holidayName && ` • ${d.holidayName} (x${d.multiplier})`}
                        {d.billableLateMinutes > 0 && ` • Muộn ${d.billableLateMinutes}p`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-espresso-950">
                        {formatVnd(d.basePay + d.holidayBonusPay)}
                      </div>
                      {d.penalty > 0 && (
                        <div className="text-[11px] text-red-600 font-semibold">
                          -{formatVnd(d.penalty)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
