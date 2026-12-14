'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Coffee,
  LayoutDashboard,
  Users,
  CalendarRange,
  Clock,
  FileCheck2,
  Wallet,
  Settings,
  ScrollText,
  QrCode,
  Bell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { formatVnDateTime } from '@/lib/time';

interface CurrentUser {
  id: string;
  employeeCode: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'STAFF';
  position: string;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard, adminOnly: false },
  { href: '/admin/attendance', label: 'Chấm công', icon: Clock, adminOnly: false },
  { href: '/admin/shifts', label: 'Ca & Xếp lịch', icon: CalendarRange, adminOnly: false },
  { href: '/admin/requests', label: 'Duyệt đơn từ', icon: FileCheck2, adminOnly: false },
  { href: '/admin/payroll', label: 'Bảng lương', icon: Wallet, adminOnly: true },
  { href: '/admin/staff', label: 'Nhân viên', icon: Users, adminOnly: true },
  { href: '/admin/settings', label: 'Cài đặt quán', icon: Settings, adminOnly: true },
  { href: '/admin/audit-logs', label: 'Nhật ký hệ thống', icon: ScrollText, adminOnly: true },
];

const ADMIN_ONLY_PREFIXES = ['/admin/payroll', '/admin/staff', '/admin/settings', '/admin/audit-logs'];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [shopName, setShopName] = useState('CafeTime');
  const [unread, setUnread] = useState(0);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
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
        if (data.user.role === 'STAFF') {
          router.replace('/staff');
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
        const data = await res.json();
        setNotifs(data.notifications || []);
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

  const isRestrictedForManager =
    user?.role === 'MANAGER' &&
    ADMIN_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    if (isRestrictedForManager) {
      router.replace('/admin');
    }
  }, [isRestrictedForManager, router]);

  if (loading || isRestrictedForManager) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-50">
        <div className="flex items-center gap-3 text-espresso-700 font-medium">
          <Coffee className="w-6 h-6 animate-pulse" /> Đang tải hệ thống...
        </div>
      </div>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'ADMIN');

  return (
    <div className="min-h-screen flex bg-cream-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-espresso-950 text-espresso-100 shrink-0 no-print">
        <div className="p-5 border-b border-espresso-800/70 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <Coffee className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-white truncate">{shopName}</div>
            <div className="text-xs text-espresso-300">
              {user?.role === 'ADMIN' ? 'Chủ quán • Toàn quyền' : 'Quản lý ca • Vận hành'}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-espresso-800 text-amber-200 shadow-sm'
                    : 'text-espresso-200 hover:bg-espresso-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-espresso-800/70 space-y-2">
          <Link
            href="/kiosk"
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2.5 text-sm font-bold text-espresso-950 hover:bg-amber-400 transition"
          >
            <QrCode className="w-4 h-4" /> Mở màn hình QR Quầy
          </Link>
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{user?.fullName}</div>
              <div className="text-xs text-espresso-300">{user?.position}</div>
            </div>
            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="p-2 rounded-lg text-espresso-300 hover:bg-espresso-800 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-espresso-950 text-espresso-100 flex flex-col h-full">
            <div className="p-4 border-b border-espresso-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Coffee className="w-5 h-5 text-amber-300" />
                <span className="font-bold text-white">{shopName}</span>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5 text-espresso-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-espresso-800 text-amber-200' : 'text-espresso-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-espresso-800 space-y-2">
              <Link
                href="/kiosk"
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2.5 text-sm font-bold text-espresso-950"
              >
                <QrCode className="w-4 h-4" /> Màn hình QR Quầy
              </Link>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-espresso-700 py-2 text-sm text-espresso-200"
              >
                <LogOut className="w-4 h-4" /> Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur border-b border-espresso-100 px-4 lg:px-6 flex items-center justify-between no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-espresso-800 hover:bg-cream-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-bold text-espresso-900 lg:hidden">{shopName}</span>
            <span className="hidden lg:inline text-sm text-espresso-500">
              Xin chào, <strong className="text-espresso-900">{user?.fullName}</strong> ({user?.position})
            </span>
          </div>

          <div className="flex items-center gap-2 relative">
            <Link
              href="/staff"
              className="text-xs font-semibold text-espresso-700 bg-cream-100 hover:bg-cream-200 px-3 py-1.5 rounded-lg"
            >
              Giao diện NV
            </Link>
            <button
              onClick={toggleNotifs}
              className="relative p-2 rounded-xl text-espresso-700 hover:bg-cream-100"
              aria-label="Thông báo"
            >
              <Bell className="w-5 h-5" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] card shadow-xl p-3 z-50 max-h-96 overflow-y-auto">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-espresso-100">
                  <span className="font-bold text-sm text-espresso-900">Thông báo</span>
                  <button
                    onClick={() => setShowNotifs(false)}
                    className="text-xs text-espresso-500 hover:text-espresso-800"
                  >
                    Đóng
                  </button>
                </div>
                {notifs.length === 0 ? (
                  <p className="text-xs text-espresso-500 py-4 text-center">Chưa có thông báo mới.</p>
                ) : (
                  <div className="space-y-2">
                    {notifs.map((n) => (
                      <Link
                        key={n.id}
                        href={n.link || '/admin'}
                        onClick={() => setShowNotifs(false)}
                        className="block rounded-xl p-2.5 hover:bg-cream-100 border border-espresso-100/70"
                      >
                        <div className="text-xs font-bold text-espresso-900">{n.title}</div>
                        <div className="text-xs text-espresso-600 mt-0.5">{n.message}</div>
                        <div className="text-[11px] text-espresso-400 mt-1">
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

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
