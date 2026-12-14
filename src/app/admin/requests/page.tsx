'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, FileCheck2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { formatVnDateTime, formatVnFullDate } from '@/lib/time';

interface RequestRow {
  id: string;
  type: 'LEAVE' | 'LATE_EARLY' | 'SHIFT_SWAP' | 'ATTENDANCE_FIX';
  workDate: string;
  subType: string | null;
  requestedMinutes: number | null;
  targetAccepted: boolean;
  proposedCheckIn: string | null;
  proposedCheckOut: string | null;
  reason: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  user: { fullName: string; position: string; employeeCode: string } | null;
  targetUser: { fullName: string } | null;
  reviewer: { fullName: string } | null;
  shift: { shiftName: string; startTime: string; endTime: string } | null;
}

const TYPE_LABEL: Record<string, string> = {
  LEAVE: 'Xin nghỉ phép',
  LATE_EARLY: 'Xin đi muộn / về sớm',
  SHIFT_SWAP: 'Đổi / Nhường ca',
  ATTENDANCE_FIX: 'Giải trình giờ công',
};

export default function AdminRequestsPage() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/requests?status=${statusFilter}`);
      const d = await res.json();
      setRequests(d.requests || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleReview = async (id: string, action: 'APPROVE' | 'REJECT') => {
    const reviewNote =
      action === 'REJECT'
        ? window.prompt('Nhập lý do từ chối (có thể bỏ trống):') || ''
        : '';

    const res = await fetch(`/api/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reviewNote }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Xử lý đơn thất bại.', 'error');
      return;
    }
    toast(
      action === 'APPROVE'
        ? 'Đã duyệt đơn & tự động cập nhật bảng công/lịch!'
        : 'Đã từ chối đơn.',
      action === 'APPROVE' ? 'success' : 'info'
    );
    void loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950 flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-amber-600" /> Trung tâm Duyệt Đơn từ
          </h1>
          <p className="text-sm text-espresso-600">
            Khi bấm Duyệt, hệ thống tự động miễn phút đi muộn, cập nhật giờ công hoặc chuyển ca cho nhân viên.
          </p>
        </div>

        <div className="flex bg-espresso-100/80 p-1 rounded-xl self-start">
          {[
            { id: 'PENDING', label: 'Chờ duyệt' },
            { id: 'APPROVED', label: 'Đã duyệt' },
            { id: 'REJECTED', label: 'Từ chối' },
            { id: 'ALL', label: 'Tất cả' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusFilter(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                statusFilter === t.id ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="card p-8 text-center text-sm text-espresso-500">Đang tải danh sách đơn...</div>
        ) : requests.length === 0 ? (
          <div className="card p-8 text-center text-sm text-espresso-500">
            Không có đơn nào trong mục này.
          </div>
        ) : (
          requests.map((r) => (
            <div
              key={r.id}
              className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-espresso-950">
                    {r.user?.fullName || 'Nhân viên'}
                  </span>
                  <span className="text-xs text-espresso-500">({r.user?.position})</span>
                  <span className="rounded-lg bg-espresso-100 text-espresso-900 px-2 py-0.5 text-xs font-bold">
                    {TYPE_LABEL[r.type]}
                  </span>
                  <StatusBadge kind="request" value={r.status} />
                </div>

                <div className="text-sm text-espresso-800">
                  Ngày áp dụng: <strong>{formatVnFullDate(r.workDate)}</strong>
                  {r.type === 'LATE_EARLY' && (
                    <span className="ml-2 text-amber-800 font-semibold">
                      • {r.subType === 'LATE' ? 'Xin đi muộn' : 'Xin về sớm'} {r.requestedMinutes} phút
                    </span>
                  )}
                  {r.type === 'SHIFT_SWAP' && (
                    <span className="ml-2 text-espresso-700">
                      • Nhường {r.shift ? `${r.shift.shiftName} (${r.shift.startTime}-${r.shift.endTime})` : 'ca'} cho{' '}
                      <strong>{r.targetUser?.fullName || '?'}</strong>{' '}
                      <span className={r.targetAccepted ? 'text-emerald-700 font-bold' : 'text-amber-700'}>
                        ({r.targetAccepted ? '✓ Đồng nghiệp đã đồng ý' : 'Chưa xác nhận'})
                      </span>
                    </span>
                  )}
                  {r.type === 'ATTENDANCE_FIX' && (
                    <span className="ml-2 text-sky-800 font-semibold">
                      • Đề xuất giờ: Vào {r.proposedCheckIn || '--'} / Ra {r.proposedCheckOut || '--'}
                    </span>
                  )}
                </div>

                <div className="text-xs text-espresso-600">Lý do: {r.reason}</div>
                <div className="text-[11px] text-espresso-400">
                  Gửi lúc {formatVnDateTime(r.createdAt)}
                  {r.reviewer && ` • Xử lý bởi ${r.reviewer.fullName}`}
                  {r.reviewNote && ` — "${r.reviewNote}"`}
                </div>
              </div>

              {r.status === 'PENDING' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleReview(r.id, 'REJECT')}
                    className="btn-secondary text-red-700 border-red-200 hover:bg-red-50 text-xs py-2"
                  >
                    <X className="w-4 h-4" /> Từ chối
                  </button>
                  <button
                    onClick={() => handleReview(r.id, 'APPROVE')}
                    className="btn-primary bg-emerald-700 hover:bg-emerald-800 text-xs py-2"
                  >
                    <Check className="w-4 h-4" /> Duyệt đơn
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
