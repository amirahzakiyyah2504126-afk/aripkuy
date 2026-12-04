import React from 'react';
import {
  Archive,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  FileText,
  Plus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { isReadyForDestruction } from '../data/seedArchives';
import { ArchiveRecord, UserRole } from '../types/archive';
import { NavSectionId } from '../utils/rbac';
import { formatIndonesianDate } from '../utils/reportGenerators';
import { WorkflowBadge } from './WorkflowBadge';

interface RoleDashboardViewProps {
  currentRole: UserRole;
  records: ArchiveRecord[];
  onNavigate: (section: NavSectionId) => void;
  onCreateNew: () => void;
  onOpenDetail: (record: ArchiveRecord) => void;
  onOpenReview: (record: ArchiveRecord) => void;
  onOpenDisposition: (record: ArchiveRecord) => void;
  onOpenHandlerAction: (record: ArchiveRecord) => void;
  onOpenRetention: (record: ArchiveRecord) => void;
}

interface StatCardItem {
  label: string;
  value: number;
  subtext: string;
  tone?: 'default' | 'blue' | 'amber' | 'emerald' | 'red';
}

export const RoleDashboardView: React.FC<RoleDashboardViewProps> = ({
  currentRole,
  records,
  onNavigate,
  onCreateNew,
  onOpenDetail,
  onOpenReview,
  onOpenDisposition,
  onOpenHandlerAction,
  onOpenRetention,
}) => {
  const sortedNewest = [...records].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  const renderStatGrid = (cards: StatCardItem[]) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const valueColor =
          card.tone === 'blue'
            ? 'text-blue-700'
            : card.tone === 'amber'
              ? 'text-amber-700'
              : card.tone === 'emerald'
                ? 'text-emerald-700'
                : card.tone === 'red'
                  ? 'text-red-700'
                  : 'text-slate-900';

        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className={`font-mono text-2xl font-bold tabular-nums ${valueColor}`}>
                {card.value}
              </span>
              <span className="truncate text-[11px] text-slate-500">
                {card.subtext}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );

  // 1. DASHBOARD SEKRETARIS
  if (currentRole === 'sekretaris1') {
    const drafts = records.filter((r) => r.workflowStatus === 'Draft');
    const waitingReview = records.filter(
      (r) =>
        r.workflowStatus === 'Menunggu Pemeriksaan Pimpinan' ||
        r.workflowStatus === 'Menunggu Disposisi'
    );
    const needRevision = records.filter((r) => r.workflowStatus === 'Perlu Revisi');
    const recentCreated = sortedNewest.slice(0, 8);

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Dashboard Sekretaris — Tata Usaha Persuratan
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Kelola pembuatan surat baru, perbaikan draft revisi, dan pantau status surat yang dikirim ke Pimpinan.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Surat Baru
          </button>
        </div>

        {renderStatGrid([
          {
            label: 'Total Surat Dibuat',
            value: records.length,
            subtext: `${records.filter((r) => r.type === 'masuk').length} masuk · ${
              records.filter((r) => r.type === 'keluar').length
            } keluar`,
          },
          {
            label: 'Surat Draft',
            value: drafts.length,
            subtext: 'Belum diajukan',
            tone: 'default',
          },
          {
            label: 'Menunggu Pemeriksaan',
            value: waitingReview.length,
            subtext: 'Sedang ditinjau Pimpinan',
            tone: 'blue',
          },
          {
            label: 'Perlu Revisi Pimpinan',
            value: needRevision.length,
            subtext: 'Perlu diperbaiki & kirim ulang',
            tone: needRevision.length > 0 ? 'red' : 'default',
          },
        ])}

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Riwayat Surat Terbaru &amp; Status Terkini
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('daftar_surat')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Lihat Semua Surat
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentCreated.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      {r.letterNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatIndonesianDate(r.letterDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.originOrDestination}</span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-900">
                    {r.subject}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <WorkflowBadge status={r.workflowStatus} />
                  <button
                    type="button"
                    onClick={() => onOpenDetail(r)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Buka
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2. DASHBOARD PIMPINAN
  if (currentRole === 'pimpinan1') {
    const incomingAll = records.filter((r) => r.type === 'masuk');
    const waitingReview = records.filter(
      (r) =>
        r.workflowStatus === 'Menunggu Pemeriksaan Pimpinan' ||
        r.workflowStatus === 'Menunggu Disposisi'
    );
    const approvedReadyDispose = records.filter(
      (r) => r.workflowStatus === 'Disetujui Pimpinan'
    );
    const alreadyDisposed = records.filter((r) =>
      [
        'Menunggu Persetujuan Pengolah',
        'Sedang Diproses Pengolah',
        'Selesai Diproses',
        'Menunggu Pengelolaan Arsip',
        'Dalam Pengelolaan Arsip',
        'Dalam Masa Retensi',
        'Jadwal Usulan Pemusnahan',
        'Selesai Diarsipkan',
      ].includes(r.workflowStatus)
    );

    const priorityQueue = [...waitingReview, ...approvedReadyDispose].slice(0, 8);

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Dashboard Pimpinan — Pemeriksaan, Tanda Tangan &amp; Disposisi
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Periksa kelengkapan surat masuk dari Sekretaris, bubuhkan tanda tangan digital, dan arahkan disposisi ke Unit Pengolah.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pemeriksaan')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Buka Antrean Pemeriksaan
          </button>
        </div>

        {renderStatGrid([
          {
            label: 'Total Surat Masuk',
            value: incomingAll.length,
            subtext: `${records.length} total surat tercatat`,
          },
          {
            label: 'Menunggu Pemeriksaan',
            value: waitingReview.length,
            subtext: 'Perlu ditinjau / TTD',
            tone: 'amber',
          },
          {
            label: 'Siap Didisposisikan',
            value: approvedReadyDispose.length,
            subtext: 'Sudah disetujui Pimpinan',
            tone: 'blue',
          },
          {
            label: 'Sudah Didisposisikan',
            value: alreadyDisposed.length,
            subtext: 'Diteruskan ke Pengolah / Arsip',
            tone: 'emerald',
          },
        ])}

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Surat Menunggu Pemeriksaan &amp; Disposisi Pimpinan
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('disposisi')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Kelola Semua Disposisi
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {priorityQueue.length > 0 ? (
              priorityQueue.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {r.letterNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Sifat: {r.urgency}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.originOrDestination}</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-slate-900">
                      {r.subject}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <WorkflowBadge status={r.workflowStatus} />
                    <button
                      type="button"
                      onClick={() => onOpenDetail(r)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Detail
                    </button>
                    {r.workflowStatus !== 'Disetujui Pimpinan' && (
                      <button
                        type="button"
                        onClick={() => onOpenReview(r)}
                        className="rounded-lg border border-blue-700 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap"
                      >
                        Periksa &amp; TTD
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenDisposition(r)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Send className="h-3 w-3" />
                      Disposisi
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                Seluruh surat yang masuk saat ini telah diperiksa dan didisposisikan.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. DASHBOARD PENGOLAH
  if (currentRole === 'pengolah1') {
    const waitingAccept = records.filter(
      (r) => r.workflowStatus === 'Menunggu Persetujuan Pengolah'
    );
    const inProgress = records.filter(
      (r) => r.workflowStatus === 'Sedang Diproses Pengolah'
    );
    const completed = records.filter((r) =>
      [
        'Selesai Diproses',
        'Menunggu Pengelolaan Arsip',
        'Dalam Pengelolaan Arsip',
        'Dalam Masa Retensi',
        'Jadwal Usulan Pemusnahan',
        'Selesai Diarsipkan',
      ].includes(r.workflowStatus)
    );

    const priorityTasks = [...waitingAccept, ...inProgress].slice(0, 8);

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Dashboard Unit Pengolah — Tindak Lanjut Disposisi
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Setujui disposisi dari Pimpinan, laksanakan arahan pekerjaan, dan teruskan surat yang selesai ke Arsiparis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tugas_pengolah')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Buka Daftar Tugas Disposisi
          </button>
        </div>

        {renderStatGrid([
          {
            label: 'Total Disposisi Diterima',
            value: records.length,
            subtext: 'Seluruh riwayat tugas',
          },
          {
            label: 'Belum Disetujui',
            value: waitingAccept.length,
            subtext: 'Menunggu konfirmasi Anda',
            tone: 'amber',
          },
          {
            label: 'Sedang Diproses',
            value: inProgress.length,
            subtext: 'Dalam pengerjaan',
            tone: 'blue',
          },
          {
            label: 'Selesai & Diteruskan',
            value: completed.length,
            subtext: 'Sudah dikirim ke Arsiparis',
            tone: 'emerald',
          },
        ])}

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Prioritas Tindak Lanjut Disposisi
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tugas_pengolah')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Semua Tugas
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {priorityTasks.length > 0 ? (
              priorityTasks.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {r.letterNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Prioritas: {r.dispositionPriority || r.urgency}</span>
                      {r.dispositionDeadline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-amber-800">
                            Batas: {formatIndonesianDate(r.dispositionDeadline)}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-slate-900">
                      {r.subject}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-600">
                      Arahan: {r.dispositionInstruction || '-'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <WorkflowBadge status={r.workflowStatus} />
                    <button
                      type="button"
                      onClick={() => onOpenDetail(r)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenHandlerAction(r)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      {r.workflowStatus === 'Menunggu Persetujuan Pengolah'
                        ? 'Setujui & Proses'
                        : 'Selesaikan'}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                Tidak ada disposisi yang menunggu tindak lanjut saat ini.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. DASHBOARD ARSIPARIS
  const waitingArchive = records
    .filter(
      (r) =>
        r.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
        r.workflowStatus === 'Selesai Diproses'
    )
    .sort((a, b) =>
      (b.forwardedToArchivistAt || b.updatedAt).localeCompare(
        a.forwardedToArchivistAt || a.updatedAt
      )
    );
  const managedArchives = records.filter((r) =>
    [
      'Dalam Pengelolaan Arsip',
      'Dalam Masa Retensi',
      'Jadwal Usulan Pemusnahan',
      'Selesai Diarsipkan',
    ].includes(r.workflowStatus)
  );
  const activeArchives = managedArchives.filter((r) => r.archiveStatus === 'Aktif');
  const inactiveArchives = managedArchives.filter((r) => r.archiveStatus === 'Inaktif');
  const retentionArchives = managedArchives.filter(
    (r) =>
      r.workflowStatus === 'Dalam Masa Retensi' ||
      r.workflowStatus === 'Selesai Diarsipkan'
  );
  const scheduledDestruction = managedArchives.filter(
    (r) =>
      r.workflowStatus === 'Jadwal Usulan Pemusnahan' || isReadyForDestruction(r)
  );
  const queueAndRecent = [
    ...waitingArchive,
    ...scheduledDestruction.slice(0, 4),
  ].slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-semibold text-slate-900">
            Dashboard Arsiparis — Klasifikasi, Retensi &amp; Penyusutan Arsip
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Kelola arsip masuk dari Unit Pengolah, simpan ke Klasifikasi &amp; Penyimpanan, tentukan masa retensi, dan jadwalkan usulan pemusnahan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('kelola_arsip')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Klasifikasi &amp; Penyimpanan ({managedArchives.length})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('antrean_arsip')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Archive className="h-3.5 w-3.5" />
            Antrean Pengarsipan ({waitingArchive.length})
          </button>
        </div>
      </div>

      {renderStatGrid([
        {
          label: 'Antrean Pengarsipan',
          value: waitingArchive.length,
          subtext: `${managedArchives.length} arsip sudah dikelola`,
          tone: 'blue',
        },
        {
          label: 'Arsip Aktif & Inaktif',
          value: activeArchives.length + inactiveArchives.length,
          subtext: `${activeArchives.length} aktif · ${inactiveArchives.length} inaktif`,
          tone: 'emerald',
        },
        {
          label: 'Tersimpan & Masa Retensi',
          value: retentionArchives.length,
          subtext: 'Masuk Klasifikasi & Penyimpanan',
        },
        {
          label: 'Jadwal Usulan Pemusnahan',
          value: scheduledDestruction.length,
          subtext: 'Penanda siap usul musnah',
          tone: 'amber',
        },
      ])}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Antrean Pengarsipan Terbaru &amp; Jadwal Usulan Pemusnahan
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('retensi')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            Buka Menu Retensi &amp; Pemusnahan
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {queueAndRecent.length > 0 ? (
            queueAndRecent.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      {r.letterNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {r.classificationCode} · Retensi {r.retentionStartYear}–{r.retentionEndYear}
                    </span>
                    {r.forwardedToArchivistAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Diteruskan {formatIndonesianDate(r.forwardedToArchivistAt)}
                        </span>
                      </>
                    )}
                    {r.proposedDestructionDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-800">
                          <CalendarClock className="h-3 w-3" />
                          Usulan Musnah: {formatIndonesianDate(r.proposedDestructionDate)}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-900">
                    {r.subject}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <WorkflowBadge status={r.workflowStatus} />
                  <button
                    type="button"
                    onClick={() => onOpenDetail(r)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRetention(r)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Kelola Arsip
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              Belum ada surat baru dalam antrean pengelolaan arsip.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
