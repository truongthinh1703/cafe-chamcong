'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Coffee,
  QrCode,
  CalendarDays,
  FileText,
  Wallet,
  Bell,
  LogOut,
  ShieldCheck,
  KeyRound,
  X,
} from 'lucide-react';
import { formatVnDateTime } from '@/lib/time';
import { useToast } from '@/components/ui/Toast';

interface CurrentUser {
  id: string;
  employeeCode: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'STAFF';
  position: string;
  hourlyRate: number;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
}

const BOTTOM_NAV = [
  { href: '/staff', label: 'Chấm công', icon: QrCode },
  { href: '/staff/schedule', label: 'Lịch làm', icon: CalendarDays },
  { href: '/staff/requests', label: 'Đơn từ', icon: FileText },
  { href: '/staff/payroll', label: 'Công & Lương', icon: Wallet },
];

export function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [shopName, setShopName] = useState('CafeTime');
  const [unread, setUnread] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (!data.user) {
          router.replace('/login');
          return;
        }
        setUser(data.user);
        if (data.shopName) setShopName(data.shopName);
        setUnread(data.unreadNotifications || 0);
        setLoading(false);
      })
      .catch(() => router.replace('/login'));
    return () => {
      active = false;
    };
  }, [router]);

  const toggleNotifs = async () => {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next) {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const d = await res.json();
        setNotifs(d.notifications || []);
      }
      if (unread > 0) {
        await fetch('/api/notifications', { method: 'PATCH' });
        setUnread(0);
      }
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pwdForm),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Không đổi được mật khẩu.', 'error');
      return;
    }
    toast('Đổi mật khẩu thành công!', 'success');
    setShowPwdModal(false);
    setPwdForm({ currentPassword: '', newPassword: '' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-50">
        <div className="flex items-center gap-2 text-espresso-700 font-medium">
          <Coffee className="w-5 h-5 animate-pulse" /> Đang tải...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 pb-20">
      <header className="sticky top-0 z-30 bg-espresso-950 text-white px-4 h-14 flex items-center justify-between shadow-sm no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
            <Coffee className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">{shopName}</div>
            <div className="text-[11px] text-espresso-300 truncate">
              {user?.fullName} • {user?.position}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 relative">
          {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && (
            <Link
              href="/admin"
              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 mr-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Quản lý
            </Link>
          )}
          <button
            onClick={toggleNotifs}
            className="relative p-2 rounded-lg text-espresso-200 hover:bg-espresso-800"
            aria-label="Thông báo"
          >
            <Bell className="w-4 h-4" />
            {unread > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unread}
              </span>
            )}
          </button>
          <button
            onClick={() => setShowPwdModal(true)}
            className="p-2 rounded-lg text-espresso-200 hover:bg-espresso-800"
            title="Đổi mật khẩu"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-2 rounded-lg text-espresso-200 hover:bg-espresso-800"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>

          {showNotifs && (
            <div className="absolute right-0 top-12 w-80 max-w-[90vw] card shadow-xl p-3 text-espresso-950 z-50 max-h-80 overflow-y-auto">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-espresso-100">
                <span className="font-bold text-sm">Thông báo</span>
                <button onClick={() => setShowNotifs(false)} className="text-xs text-espresso-500">
                  Đóng
                </button>
              </div>
              {notifs.length === 0 ? (
                <p className="text-xs text-espresso-500 py-4 text-center">Chưa có thông báo.</p>
              ) : (
                <div className="space-y-2">
                  {notifs.map((n) => (
                    <Link
                      key={n.id}
                      href={n.link || '/staff'}
                      onClick={() => setShowNotifs(false)}
                      className="block rounded-xl p-2.5 bg-cream-50 hover:bg-cream-100 border border-espresso-100"
                    >
                      <div className="text-xs font-bold">{n.title}</div>
                      <div className="text-xs text-espresso-600 mt-0.5">{n.message}</div>
                      <div className="text-[10px] text-espresso-400 mt-1">
                        {formatVnDateTime(n.createdAt)}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-4">{children}</main>

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-espresso-100 shadow-[0_-2px_12px_rgba(44,24,16,0.06)] no-print">
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/staff' ? pathname === '/staff' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  isActive ? 'text-espresso-900' : 'text-espresso-400 hover:text-espresso-700'
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl transition ${
                    isActive ? 'bg-espresso-100 text-espresso-900' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {showPwdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="card w-full max-w-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-espresso-900">Đổi mật khẩu</h3>
              <button onClick={() => setShowPwdModal(false)}>
                <X className="w-5 h-5 text-espresso-500" />
              </button>
            </div>
            <form onSubmit={handleChangePwd} className="space-y-3">
              <div>
                <label className="label-text">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  required
                  className="input-field"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  className="input-field"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                />
              </div>
              <button type="submit" className="btn-primary w-full">
                Lưu mật khẩu mới
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
