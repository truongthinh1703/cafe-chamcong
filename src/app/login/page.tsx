'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Coffee, QrCode, Lock, Phone, ArrowRight } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || 'Đăng nhập thất bại.', 'error');
        return;
      }
      toast(`Chào mừng ${data.user.fullName}!`, 'success');
      if (data.user.role === 'STAFF') {
        router.replace('/staff');
      } else {
        router.replace('/admin');
      }
    } catch {
      toast('Không thể kết nối máy chủ.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (id: string, pwd: string) => {
    setIdentifier(id);
    setPassword(pwd);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-cream-100 via-cream-50 to-espresso-100">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-espresso-900 text-amber-300 flex items-center justify-center shadow-lg">
            <Coffee className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-espresso-950">CafeTime</h1>
          <p className="text-sm text-espresso-600">
            Hệ thống Chấm công QR, Xếp ca & Tính lương Quán Cafe
          </p>
        </div>

        <div className="card p-6 shadow-md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label-text">Số điện thoại hoặc Mã nhân viên</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-espresso-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  placeholder="VD: 0900000001 hoặc NV001"
                  className="input-field pl-10"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label-text">Mật khẩu</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-espresso-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  placeholder="Nhập mật khẩu"
                  className="input-field pl-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-espresso-100">
            <Link
              href="/kiosk"
              className="btn-secondary w-full text-espresso-800 border-amber-300 bg-amber-50 hover:bg-amber-100"
            >
              <QrCode className="w-4 h-4 text-amber-700" />
              Mở màn hình QR chấm công tại quầy (POS / iPad)
            </Link>
          </div>
        </div>

        {/* Quick-test credentials box: only shown in local dev or when explicitly enabled */}
        {(process.env.NODE_ENV !== 'production' ||
          process.env.NEXT_PUBLIC_SHOW_DEMO_LOGIN === 'true') && (
          <div className="card p-4 bg-white/80 text-xs text-espresso-700 space-y-2">
            <div className="font-bold text-espresso-900">Tài khoản thử nhanh (Local Dev):</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => quickFill('0900000001', 'admin123')}
                className="rounded-lg border border-espresso-200 px-2 py-1.5 hover:bg-cream-100 text-left"
              >
                <div className="font-bold text-espresso-900">Chủ quán</div>
                <div className="text-[11px] text-espresso-500">ADMIN / admin123</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('0900000002', '123456')}
                className="rounded-lg border border-espresso-200 px-2 py-1.5 hover:bg-cream-100 text-left"
              >
                <div className="font-bold text-espresso-900">Quản lý</div>
                <div className="text-[11px] text-espresso-500">QL001 / 123456</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('0900000003', '123456')}
                className="rounded-lg border border-espresso-200 px-2 py-1.5 hover:bg-cream-100 text-left"
              >
                <div className="font-bold text-espresso-900">Nhân viên</div>
                <div className="text-[11px] text-espresso-500">NV001 / 123456</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
