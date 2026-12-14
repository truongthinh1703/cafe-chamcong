'use client';

import React from 'react';

const ATTENDANCE_MAP: Record<string, { label: string; cls: string }> = {
  WORKING: { label: 'Đang trong ca', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  ON_TIME: { label: 'Đúng giờ', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  LATE: { label: 'Đi muộn', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  EARLY_LEAVE: { label: 'Về sớm', cls: 'bg-orange-100 text-orange-900 border-orange-200' },
  LATE_AND_EARLY: { label: 'Muộn & Về sớm', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  MISSING_CHECKOUT: { label: 'Quên Check-out', cls: 'bg-red-100 text-red-800 border-red-200' },
  ABSENT: { label: 'Vắng không phép', cls: 'bg-red-100 text-red-900 border-red-300' },
  LEAVE_APPROVED: { label: 'Nghỉ có phép', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const REQUEST_MAP: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Từ chối', cls: 'bg-red-100 text-red-800 border-red-200' },
};

const PAYROLL_MAP: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Nháp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  CALCULATED: { label: 'Đã tính', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  APPROVED: { label: 'Đã chốt', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  PAID: { label: 'Đã thanh toán', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  UNPAID: { label: 'Chưa chuyển', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
};

const GRADE_MAP: Record<string, { label: string; cls: string }> = {
  XUAT_SAC: { label: 'Xuất sắc', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  TOT: { label: 'Tốt', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  TRUNG_BINH: { label: 'Trung bình', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  YEU: { label: 'Cần cải thiện', cls: 'bg-red-100 text-red-800 border-red-200' },
};

export function StatusBadge({
  kind,
  value,
}: {
  kind: 'attendance' | 'request' | 'payroll' | 'grade';
  value: string;
}) {
  const map =
    kind === 'attendance'
      ? ATTENDANCE_MAP
      : kind === 'request'
      ? REQUEST_MAP
      : kind === 'payroll'
      ? PAYROLL_MAP
      : GRADE_MAP;
  const info = map[value] || { label: value, cls: 'bg-gray-100 text-gray-800 border-gray-200' };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${info.cls}`}
    >
      {info.label}
    </span>
  );
}
