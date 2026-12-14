'use client';

import React, { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { formatVnDateTime } from '@/lib/time';

interface AuditItem {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/audit-logs')
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-espresso-950 flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-espresso-700" /> Nhật ký hệ thống (Audit Log)
        </h1>
        <p className="text-sm text-espresso-600">
          Ghi nhận minh bạch toàn bộ thao tác sửa giờ công, điểm danh thủ công, duyệt đơn và chốt lương.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-cream-100 text-espresso-700 text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Thời gian</th>
                <th className="px-4 py-3 text-left">Người thực hiện</th>
                <th className="px-4 py-3 text-left">Hành động</th>
                <th className="px-4 py-3 text-left">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-espresso-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-espresso-500">
                    Đang tải nhật ký...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-espresso-500">
                    Chưa có nhật ký nào.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-cream-50/70">
                    <td className="px-4 py-2.5 text-xs text-espresso-500 whitespace-nowrap">
                      {formatVnDateTime(l.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-espresso-900 whitespace-nowrap">
                      {l.actorName}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-espresso-100 text-espresso-800 px-2 py-0.5 text-xs font-mono">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-espresso-800">{l.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
