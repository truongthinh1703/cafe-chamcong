'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Coffee, Lock, RefreshCw, Users, ShieldCheck, ArrowLeft, Clock } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { formatVnTime } from '@/lib/time';

interface KioskData {
  shopName: string;
  shopAddress: string;
  serverNowMs: number;
  token: string;
  code6: string;
  stepSeconds: number;
  expiresAtMs: number;
  remainingSeconds: number;
  qrDataUrl: string;
  workingNow: Array<{
    id: string;
    fullName: string;
    position: string;
    checkInAt: string;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    lateMinutes: number;
  }>;
}

export default function KioskPage() {
  const { toast } = useToast();
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [data, setData] = useState<KioskData | null>(null);
  const [countdown, setCountdown] = useState(30);
  const [clockText, setClockText] = useState('--:--:--');
  const [dateText, setDateText] = useState('');

  const localExpiresAtRef = useRef(0);
  const clockOffsetMsRef = useRef(0);
  const isFetchingRef = useRef(false);
  const lastFetchAtRef = useRef(0);

  const fetchQr = useCallback(async (force = false) => {
    if (isFetchingRef.current) return;
    if (!force && Date.now() - lastFetchAtRef.current < 3000) return;

    isFetchingRef.current = true;
    lastFetchAtRef.current = Date.now();
    try {
      const res = await fetch('/api/kiosk/qr', { cache: 'no-store' });
      if (res.status === 401) {
        setLocked(true);
        return;
      }
      if (!res.ok) return;
      const json: KioskData = await res.json();
      const nowLocal = Date.now();
      clockOffsetMsRef.current = json.serverNowMs - nowLocal;
      const safeRem = Math.max(2, Number(json.remainingSeconds) || json.stepSeconds || 30);
      localExpiresAtRef.current = nowLocal + safeRem * 1000;
      setLocked(false);
      setData(json);
      setCountdown(safeRem);
    } catch {
      // keep showing last state until network returns
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void fetchQr(true);
  }, [fetchQr]);

  // Refresh immediately when returning to the Kiosk tab after QR expired
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden && !locked && Date.now() >= localExpiresAtRef.current) {
        void fetchQr(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [locked, fetchQr]);

  // Smooth 1-second tick using server-synced relative countdown (immune to device clock skew)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date(Date.now() + clockOffsetMsRef.current);
      setClockText(
        now.toLocaleTimeString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setDateText(
        now.toLocaleDateString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      );

      if (!locked && localExpiresAtRef.current > 0) {
        const rem = Math.ceil((localExpiresAtRef.current - Date.now()) / 1000);
        if (rem <= 0) {
          if (!document.hidden) {
            void fetchQr(false);
          }
        } else {
          setCountdown(rem);
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [locked, fetchQr]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/kiosk/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Sai mã PIN.', 'error');
      return;
    }
    toast('Đã mở khóa màn hình Kiosk quầy thu ngân!', 'success');
    setPin('');
    setLocked(false);
    void fetchQr(true);
  };

  if (locked) {
    return (
      <div className="min-h-screen bg-espresso-950 text-white flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-espresso-900 border border-espresso-800 p-6 shadow-2xl space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold">Mở khóa Kiosk Chấm công</h1>
            <p className="text-xs text-espresso-300">
              Nhập mã PIN Quản lý để hiển thị mã QR chấm công trên POS / iPad tại quầy (mặc định: 1234).
            </p>
          </div>
          <form onSubmit={handleUnlock} className="space-y-4">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              required
              placeholder="Nhập mã PIN..."
              className="w-full rounded-xl bg-espresso-950 border border-espresso-700 px-4 py-3 text-center text-2xl font-mono tracking-[0.4em] text-white focus:border-amber-400 focus:outline-none"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-500 py-3 font-bold text-espresso-950 hover:bg-amber-400 transition"
            >
              Mở màn hình QR Quầy
            </button>
          </form>
          <div className="text-center">
            <Link href="/login" className="text-xs text-espresso-300 hover:text-white inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Quay lại trang đăng nhập
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const pct = data ? Math.max(0, Math.min(100, (countdown / data.stepSeconds) * 100)) : 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-espresso-950 via-[#382117] to-espresso-900 text-white p-4 lg:p-8 flex flex-col">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-espresso-800/80">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <Coffee className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl lg:text-2xl font-bold tracking-tight">
              {data?.shopName || 'Tiệm Cafe'} — Trạm Chấm Công
            </h1>
            <p className="text-xs text-espresso-300">{data?.shopAddress || 'Đặt tại quầy thu ngân'}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-2xl lg:text-3xl font-mono font-bold text-amber-300 tabular-nums">
              {clockText}
            </div>
            <div className="text-xs text-espresso-300 capitalize">{dateText}</div>
          </div>
          <Link
            href="/admin"
            className="rounded-xl border border-espresso-700 bg-espresso-900/70 px-3 py-2 text-xs font-semibold text-espresso-200 hover:bg-espresso-800"
          >
            Quản trị
          </Link>
        </div>
      </div>

      {/* Center Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 py-6 items-center max-w-6xl w-full mx-auto">
        {/* Left: Dynamic QR Card */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-md rounded-3xl bg-white text-espresso-950 p-6 lg:p-8 shadow-2xl text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1 text-xs font-bold text-emerald-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Mã QR chống chấm hộ • Tự đổi mỗi {data?.stepSeconds || 30}s
            </div>

            {data?.qrDataUrl ? (
              <div className="relative mx-auto w-64 h-64 sm:w-72 sm:h-72 rounded-2xl border-4 border-espresso-900/10 p-2 bg-white shadow-inner flex items-center justify-center">
                <img
                  src={data.qrDataUrl}
                  alt="QR Chấm công động"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="mx-auto w-64 h-64 rounded-2xl bg-cream-100 flex items-center justify-center text-espresso-500">
                Đang tạo mã QR...
              </div>
            )}

            {/* Progress bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-espresso-600">
                <span className="flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5 text-amber-600" />
                  Đổi mã sau <strong className="text-espresso-950 tabular-nums">{countdown}s</strong>
                </span>
                <span>Nhân viên mở app → Quét QR + Selfie</span>
              </div>
              <div className="h-2 w-full rounded-full bg-espresso-100 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-espresso-800 transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {/* 6-digit rotating backup code */}
            <div className="rounded-2xl bg-cream-100 border border-espresso-200 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-espresso-600">
                Mã 6 số dự phòng (khi camera mờ/lỗi)
              </div>
              <div className="text-3xl font-mono font-extrabold tracking-[0.25em] text-espresso-950 mt-1 tabular-nums">
                {data?.code6 ? `${data.code6.slice(0, 3)} ${data.code6.slice(3)}` : '--- ---'}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Active Staff On Shift */}
        <div className="lg:col-span-5 rounded-3xl bg-espresso-900/70 border border-espresso-800 p-6 space-y-4 self-stretch flex flex-col">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg flex items-center gap-2 text-amber-200">
              <Users className="w-5 h-5" /> Đang trong ca ({data?.workingNow.length || 0})
            </h2>
            <button
              onClick={() => void fetchQr(true)}
              className="p-2 rounded-lg text-espresso-300 hover:bg-espresso-800 hover:text-white"
              title="Làm mới"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[420px]">
            {!data || data.workingNow.length === 0 ? (
              <div className="py-12 text-center text-sm text-espresso-400">
                Chưa có nhân viên nào chấm công vào ca.
              </div>
            ) : (
              data.workingNow.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-2xl bg-espresso-950/70 border border-espresso-800 px-4 py-3"
                >
                  <div>
                    <div className="font-bold text-white">{w.fullName}</div>
                    <div className="text-xs text-espresso-300">
                      {w.position}
                      {w.scheduledStart && ` • Ca ${w.scheduledStart}–${w.scheduledEnd}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1 justify-end">
                      <Clock className="w-3.5 h-3.5" /> Vào {formatVnTime(w.checkInAt)}
                    </div>
                    {w.lateMinutes > 0 && (
                      <div className="text-[11px] text-amber-400">Muộn {w.lateMinutes}p</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl bg-espresso-950/60 p-3 text-xs text-espresso-300 leading-relaxed">
            <strong className="text-amber-200">Hướng dẫn:</strong> Nhân viên mở ứng dụng trên điện
            thoại → bấm <strong>Chấm công Vào / Ra</strong> → hướng camera quét mã QR bên trái (hoặc
            nhập mã 6 số) → chụp Selfie trực tiếp để hoàn tất.
          </div>
        </div>
      </div>
    </div>
  );
}
