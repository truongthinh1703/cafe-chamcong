'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Clock,
  AlertTriangle,
  Wallet,
  QrCode,
  Camera,
  RefreshCw,
  FileCheck2,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  formatMinutesToHours,
  formatVnFullDate,
  formatVnTime,
  formatVnd,
} from '@/lib/time';

interface DashboardData {
  today: string;
  month: string;
  role?: 'ADMIN' | 'MANAGER';
  shopName: string;
  stats: {
    activeStaffCount: number;
    todayShiftsCount: number;
    workingNowCount: number;
    lateTodayCount: number;
    pendingRequestsCount: number;
    missingCheckoutCount: number;
    estimatedTotalNet: number | null;
    estimatedTotalMinutes: number;
  };
  workingNow: Array<{
    id: string;
    checkInAt: string;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    lateMinutes: number;
    checkInSelfieUrl: string | null;
    user: { fullName: string; position: string } | null;
  }>;
  notCheckedInYet: Array<{
    id: string;
    shiftName: string;
    startTime: string;
    endTime: string;
    user: { fullName: string; position: string } | null;
  }>;
  recentSelfies: Array<{
    id: string;
    workDate: string;
    checkInAt: string;
    checkInSelfieUrl: string;
    status: string;
    user: { fullName: string; position: string } | null;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-espresso-950">
            Tổng quan vận hành hôm nay ({data ? formatVnFullDate(data.today) : '...'})
          </h1>
          <p className="text-sm text-espresso-600">
            {data?.role === 'MANAGER'
              ? 'Theo dõi ai đang trong ca, cảnh báo đi trễ / quên check-out và tổng giờ công tháng.'
              : 'Theo dõi ai đang trong ca, cảnh báo đi trễ / quên check-out và quỹ lương tạm tính tháng.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
          <Link href="/kiosk" className="btn-primary text-xs bg-amber-600 hover:bg-amber-700">
            <QrCode className="w-4 h-4" /> Mở Kiosk QR Quầy
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-espresso-500">
            <span>Đang trong ca</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-espresso-950">
            {data?.stats.workingNowCount ?? 0}
            <span className="text-sm font-medium text-espresso-400">
              {' '}
              / {data?.stats.todayShiftsCount ?? 0} ca
            </span>
          </div>
          <div className="text-xs text-espresso-500">
            {data?.stats.activeStaffCount ?? 0} nhân viên đang làm việc
          </div>
        </div>

        <Link href="/admin/requests" className="card p-4 space-y-1 hover:bg-cream-50 transition">
          <div className="flex items-center justify-between text-xs font-semibold text-espresso-500">
            <span>Đơn chờ duyệt</span>
            <FileCheck2 className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-700">
            {data?.stats.pendingRequestsCount ?? 0}
          </div>
          <div className="text-xs text-espresso-500">Nghỉ phép, đi muộn, đổi ca, giải trình</div>
        </Link>

        <Link href="/admin/attendance" className="card p-4 space-y-1 hover:bg-cream-50 transition">
          <div className="flex items-center justify-between text-xs font-semibold text-espresso-500">
            <span>Cảnh báo chấm công</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-extrabold text-red-700">
            {(data?.stats.missingCheckoutCount ?? 0) + (data?.stats.lateTodayCount ?? 0)}
          </div>
          <div className="text-xs text-espresso-500">
            {data?.stats.missingCheckoutCount ?? 0} quên check-out • {data?.stats.lateTodayCount ?? 0} trễ hôm nay
          </div>
        </Link>

        {data?.role === 'ADMIN' && data.stats.estimatedTotalNet !== null ? (
          <Link href="/admin/payroll" className="card p-4 space-y-1 hover:bg-cream-50 transition">
            <div className="flex items-center justify-between text-xs font-semibold text-espresso-500">
              <span>Quỹ lương tạm tính ({data?.month || ''})</span>
              <Wallet className="w-4 h-4 text-espresso-700" />
            </div>
            <div className="text-2xl font-extrabold text-espresso-950">
              {formatVnd(data.stats.estimatedTotalNet)}
            </div>
            <div className="text-xs text-espresso-500">
              Tổng {formatMinutesToHours(data.stats.estimatedTotalMinutes ?? 0)} công toàn quán
            </div>
          </Link>
        ) : (
          <Link href="/admin/attendance" className="card p-4 space-y-1 hover:bg-cream-50 transition">
            <div className="flex items-center justify-between text-xs font-semibold text-espresso-500">
              <span>Tổng giờ công ({data?.month || ''})</span>
              <Clock className="w-4 h-4 text-espresso-700" />
            </div>
            <div className="text-2xl font-extrabold text-espresso-950">
              {formatMinutesToHours(data?.stats.estimatedTotalMinutes ?? 0)}
            </div>
            <div className="text-xs text-espresso-500">Tổng giờ làm toàn quán tháng này</div>
          </Link>
        )}
      </div>

      {/* Main 2-column Live Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Working Now */}
          <div className="card p-5 space-y-3">
            <h2 className="font-bold text-espresso-950 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              Nhân viên đang trong ca ({data?.workingNow.length ?? 0})
            </h2>
            {!data || data.workingNow.length === 0 ? (
              <p className="text-xs text-espresso-500 py-4">Hiện chưa có nhân viên nào đang trong ca.</p>
            ) : (
              <div className="space-y-2">
                {data.workingNow.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between rounded-xl bg-cream-50 border border-espresso-100 p-3"
                  >
                    <div className="flex items-center gap-3">
                      {w.checkInSelfieUrl ? (
                        <button
                          onClick={() => setLightbox(w.checkInSelfieUrl)}
                          className="w-10 h-10 rounded-xl overflow-hidden border border-espresso-200 shrink-0"
                        >
                          <img src={w.checkInSelfieUrl} alt="" className="w-full h-full object-cover" />
                        </button>
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-espresso-100 text-espresso-700 flex items-center justify-center font-bold text-sm">
                          {w.user?.fullName.slice(0, 1) || '?'}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-sm text-espresso-950">{w.user?.fullName}</div>
                        <div className="text-xs text-espresso-500">
                          {w.user?.position}
                          {w.scheduledStart && ` • Ca ${w.scheduledStart}–${w.scheduledEnd}`}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-emerald-700 flex items-center gap-1 justify-end">
                        <Clock className="w-3.5 h-3.5" /> Vào {formatVnTime(w.checkInAt)}
                      </div>
                      {w.lateMinutes > 0 && (
                        <div className="text-[11px] text-amber-700 font-semibold">
                          Đi muộn {w.lateMinutes}p
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Scheduled Today But Not Checked In */}
          <div className="card p-5 space-y-3">
            <h2 className="font-bold text-espresso-950">
              Lịch ca hôm nay chưa chấm công vào ({data?.notCheckedInYet.length ?? 0})
            </h2>
            {!data || data.notCheckedInYet.length === 0 ? (
              <p className="text-xs text-espresso-500 py-3">Tất cả ca hôm nay đã vào làm hoặc chưa xếp lịch.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data.notCheckedInYet.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl bg-cream-50 border border-espresso-100 p-3 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-sm text-espresso-950">{s.user?.fullName}</div>
                      <div className="text-xs text-espresso-500">{s.user?.position}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-espresso-900">{s.shiftName}</div>
                      <div className="text-xs text-espresso-600">
                        {s.startTime}–{s.endTime}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Latest Selfie Verification Grid */}
        <div className="lg:col-span-5 card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-espresso-950 flex items-center gap-2">
              <Camera className="w-4 h-4 text-amber-600" /> Ảnh Selfie chấm công gần nhất
            </h2>
            <Link href="/admin/attendance" className="text-xs font-semibold text-amber-700">
              Xem tất cả
            </Link>
          </div>
          {!data || data.recentSelfies.length === 0 ? (
            <p className="text-xs text-espresso-500 py-8 text-center">
              Chưa có ảnh Selfie nào. Khi nhân viên chấm công bằng QR + Selfie, ảnh sẽ hiển thị tại đây để bạn lướt mắt kiểm tra nhanh.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {data.recentSelfies.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setLightbox(item.checkInSelfieUrl)}
                  className="group relative rounded-xl overflow-hidden border border-espresso-200 text-left"
                >
                  <img
                    src={item.checkInSelfieUrl}
                    alt={item.user?.fullName || 'Selfie'}
                    className="w-full h-32 object-cover group-hover:scale-105 transition"
                  />
                  <div className="p-2 bg-white">
                    <div className="text-xs font-bold text-espresso-950 truncate">
                      {item.user?.fullName}
                    </div>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[11px] text-espresso-500">
                        {formatVnTime(item.checkInAt)}
                      </span>
                      <StatusBadge kind="attendance" value={item.status} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLightbox(null)} className="absolute -top-10 right-0 text-white">
              <X className="w-7 h-7" />
            </button>
            <img src={lightbox} alt="Selfie" className="w-full rounded-2xl shadow-2xl" />
          </div>
        </div>
      )}
    </div>
  );
}
