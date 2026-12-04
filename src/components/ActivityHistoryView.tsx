import React, { useMemo, useState } from 'react';
import { Eye, History, Search } from 'lucide-react';
import { ActivityLogEntry, ArchiveRecord, UserRole } from '../types/archive';

interface ActivityHistoryViewProps {
  records: ArchiveRecord[];
  currentRole: UserRole;
  onOpenDetail: (record: ArchiveRecord) => void;
}

export const ActivityHistoryView: React.FC<ActivityHistoryViewProps> = ({
  records,
  currentRole,
  onOpenDetail,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('semua');

  const flattenedLogs = useMemo(() => {
    const items: Array<{ entry: ActivityLogEntry; record: ArchiveRecord }> = [];
    for (const rec of records) {
      for (const entry of rec.activityHistory) {
        items.push({ entry, record: rec });
      }
    }
    return items.sort((a, b) => b.entry.timestamp.localeCompare(a.entry.timestamp));
  }, [records]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flattenedLogs.filter(({ entry, record }) => {
      if (roleFilter === 'saya' && entry.actorRole !== currentRole) return false;
      if (roleFilter !== 'semua' && roleFilter !== 'saya' && entry.actorRole !== roleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.letterNumber.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.toStatus.toLowerCase().includes(q) ||
        record.subject.toLowerCase().includes(q) ||
        (entry.note || '').toLowerCase().includes(q)
      );
    });
  }, [flattenedLogs, searchQuery, roleFilter, currentRole]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-4 border-b border-slate-200 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Riwayat Aktivitas &amp; Audit Alur Surat
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Seluruh catatan perubahan status, persetujuan, disposisi, tindak lanjut, dan pengelolaan arsip tercatat otomatis.
            </p>
          </div>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {filteredLogs.length} catatan aktivitas
        </span>
      </div>

      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {[
            ['semua', 'Semua Aktivitas'],
            ['saya', 'Aktivitas Peran Saya'],
            ['sekretaris1', 'Sekretaris'],
            ['pimpinan1', 'Pimpinan'],
            ['pengolah1', 'Pengolah'],
            ['arsiparis1', 'Arsiparis'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRoleFilter(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor surat, tindakan, status..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="px-5 py-3">Waktu</th>
              <th className="px-4 py-3">Pengguna &amp; Peran</th>
              <th className="px-4 py-3">Nomor &amp; Perihal Surat</th>
              <th className="px-4 py-3">Tindakan &amp; Transisi Status</th>
              <th className="px-5 py-3 text-right">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredLogs.slice(0, 120).map(({ entry, record }) => (
              <tr key={entry.id} className="hover:bg-slate-50/80">
                <td className="px-5 py-3 align-top font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                  {new Intl.DateTimeFormat('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(entry.timestamp))}
                </td>
                <td className="px-4 py-3 align-top">
                  <p className="font-semibold text-slate-900">{entry.actorName}</p>
                  <p className="font-mono text-[11px] text-slate-500">{entry.actorRole}</p>
                </td>
                <td className="max-w-xs px-4 py-3 align-top">
                  <p className="font-mono font-semibold text-slate-900">
                    {entry.letterNumber}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-600">
                    {record.subject}
                  </p>
                </td>
                <td className="max-w-md px-4 py-3 align-top">
                  <p className="font-semibold text-slate-900">{entry.action}</p>
                  <p className="mt-0.5 text-[11px] text-blue-800">
                    {entry.fromStatus === '-'
                      ? `→ ${entry.toStatus}`
                      : `${entry.fromStatus} → ${entry.toStatus}`}
                  </p>
                  {entry.note && (
                    <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                      {entry.note}
                    </p>
                  )}
                </td>
                <td className="px-5 py-3 align-top text-right">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(record)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Buka
                  </button>
                </td>
              </tr>
            ))}
            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-500">
                  Belum ada catatan aktivitas yang sesuai dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
