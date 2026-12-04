import React from 'react';
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  PenSquare,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ArchiveRecord, ReportConfig, UserRole } from '../types/archive';
import {
  canRoleDeleteLetter,
  canRoleDisposeLetter,
  canRoleEditLetter,
  canRoleHandleDisposition,
  canRoleManageArchive,
  canRoleReviewLetter,
  canRoleSubmitToLeader,
  getWorkflowStageIndex,
} from '../utils/rbac';
import {
  formatIndonesianDate,
  formatLongIndonesianDate,
  generateSingleLetterPdf,
} from '../utils/reportGenerators';
import { WorkflowBadge } from './WorkflowBadge';

interface LetterDetailViewProps {
  record: ArchiveRecord;
  currentRole: UserRole;
  reportConfig: ReportConfig;
  onBack: () => void;
  onEditLetter: (record: ArchiveRecord) => void;
  onSubmitToLeader: (record: ArchiveRecord) => void;
  onDeleteDraft: (record: ArchiveRecord) => void;
  onOpenReview: (record: ArchiveRecord) => void;
  onOpenDisposition: (record: ArchiveRecord) => void;
  onOpenHandlerAction: (record: ArchiveRecord) => void;
  onOpenRetention: (record: ArchiveRecord) => void;
}

const STAGES = [
  { label: 'Sekretaris', desc: 'Registrasi & Pengiriman' },
  { label: 'Pimpinan', desc: 'Pemeriksaan, TTD & Disposisi' },
  { label: 'Unit Pengolah', desc: 'Tindak Lanjut Disposisi' },
  { label: 'Arsiparis', desc: 'Klasifikasi, Retensi & Arsip' },
];

export const LetterDetailView: React.FC<LetterDetailViewProps> = ({
  record,
  currentRole,
  reportConfig,
  onBack,
  onEditLetter,
  onSubmitToLeader,
  onDeleteDraft,
  onOpenReview,
  onOpenDisposition,
  onOpenHandlerAction,
  onOpenRetention,
}) => {
  const stageIdx = getWorkflowStageIndex(record.workflowStatus);
  const lastActivity = record.activityHistory[0];

  const isImageAttachment =
    record.attachmentDataUrl &&
    (record.attachmentDataUrl.startsWith('data:image/') ||
      /\.(png|jpg|jpeg|webp)$/i.test(record.attachmentName || ''));
  const isPdfAttachment =
    record.attachmentDataUrl &&
    record.attachmentDataUrl.startsWith('data:application/pdf');

  const canEdit = canRoleEditLetter(currentRole, record);
  const canDelete = canRoleDeleteLetter(currentRole, record);
  const canSubmit = canRoleSubmitToLeader(currentRole, record);
  const canReview = canRoleReviewLetter(currentRole, record);
  const canDispose = canRoleDisposeLetter(currentRole, record);
  const canHandle = canRoleHandleDisposition(currentRole, record);
  const canArchive = canRoleManageArchive(currentRole, record);

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Daftar
          </button>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-bold text-slate-900">
              {record.subject}
            </h1>
            <WorkflowBadge status={record.workflowStatus} />
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-900">
              {record.letterNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>ID: <span className="font-mono">{record.id}</span></span>
            <span aria-hidden="true">·</span>
            <span>{record.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}</span>
            <span aria-hidden="true">·</span>
            <span>Sifat: {record.urgency}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditLetter(record)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <PenSquare className="h-3.5 w-3.5" />
              Edit Surat
            </button>
          )}
          {canSubmit && (
            <button
              type="button"
              onClick={() => onSubmitToLeader(record)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim ke Pimpinan
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeleteDraft(record)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Draft
            </button>
          )}

          {canReview && (
            <button
              type="button"
              onClick={() => onOpenReview(record)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Periksa &amp; TTD Digital
            </button>
          )}
          {canDispose && (
            <button
              type="button"
              onClick={() => onOpenDisposition(record)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Buat Disposisi
            </button>
          )}

          {canHandle && (
            <button
              type="button"
              onClick={() => onOpenHandlerAction(record)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Proses / Selesaikan Disposisi
            </button>
          )}

          {canArchive && (
            <button
              type="button"
              onClick={() => onOpenRetention(record)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Archive className="h-3.5 w-3.5" />
              Kelola Arsip &amp; Retensi
            </button>
          )}

          <button
            type="button"
            onClick={() => generateSingleLetterPdf(record, reportConfig)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Lembar Kendali PDF
          </button>
        </div>
      </div>

      {/* Visualisasi Alur Proses Surat (Timeline Horizontal) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-xs font-semibold text-slate-900">
              Visualisasi Alur Perjalanan Surat
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {lastActivity
                ? `Diproses terakhir oleh ${lastActivity.actorName} pada ${formatIndonesianDate(
                    lastActivity.timestamp
                  )} (${lastActivity.action})`
                : 'Melacak tahapan dari Sekretaris hingga Arsiparis.'}
            </p>
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            Tahap {stageIdx + 1} dari 4
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((stage, idx) => {
            const isCompleted = idx < stageIdx || record.workflowStatus === 'Selesai Diarsipkan';
            const isActive = idx === stageIdx && record.workflowStatus !== 'Selesai Diarsipkan';
            return (
              <div
                key={stage.label}
                className={`rounded-lg border px-4 py-3 ${
                  isActive
                    ? 'border-blue-700 bg-blue-50/70'
                    : isCompleted
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    0{idx + 1}
                  </span>
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  ) : isActive ? (
                    <span className="text-[11px] font-semibold text-blue-700">Tahap Aktif</span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu</span>
                  )}
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-900">{stage.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-600">{stage.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content Split: Detail & Lampiran vs Riwayat */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 cols */}
        <div className="space-y-6 xl:col-span-2">
          {/* Revision Alert if any */}
          {record.workflowStatus === 'Perlu Revisi' && record.revisionNotes && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <p className="font-semibold">Surat Dikembalikan untuk Revisi</p>
              <p className="mt-1 leading-relaxed">{record.revisionNotes}</p>
            </div>
          )}

          {/* Identitas & Isi Surat */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="border-b border-slate-100 pb-3 text-xs font-semibold text-slate-900">
              Identitas &amp; Ringkasan Surat
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  {record.type === 'masuk' ? 'Instansi Pengirim' : 'Instansi Penerima / Tujuan'}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-900">
                  {record.originOrDestination}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Kode Klasifikasi &amp; Lokasi Arsip
                </p>
                <p className="mt-1 text-xs text-slate-900">
                  <span className="font-mono font-semibold">{record.classificationCode}</span>
                  {record.classificationName ? ` — ${record.classificationName}` : ''}
                </p>
                {(record.storageLocation || record.storageCode) && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                    {record.storageLocation || '-'}
                    {record.storageCode ? ` (${record.storageCode})` : ''}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Tanggal Surat</p>
                <p className="mt-1 font-mono text-xs text-slate-900 tabular-nums">
                  {formatLongIndonesianDate(record.letterDate)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  {record.type === 'masuk' ? 'Tanggal Diterima' : 'Terakhir Diperbarui'}
                </p>
                <p className="mt-1 font-mono text-xs text-slate-900 tabular-nums">
                  {formatLongIndonesianDate(
                    record.type === 'masuk' ? record.receivedDate : record.updatedAt
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-[11px] font-medium text-slate-500">Isi / Ringkasan Surat</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {record.bodyText || 'Belum ada ringkasan isi naskah surat yang dicatat.'}
              </p>
            </div>
          </div>

          {/* Disposisi, Tanda Tangan & Pengarsipan */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-semibold text-slate-900">
                Persetujuan &amp; Disposisi Pimpinan
              </h3>
              {record.digitalSignature ? (
                <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-blue-900">
                    <ShieldCheck className="h-4 w-4 text-blue-700" />
                    <span>Tanda Tangan Digital Terverifikasi</span>
                  </div>
                  <p className="mt-1 text-slate-800">{record.digitalSignature.signerName}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                    ID: {record.digitalSignature.signatureId} ·{' '}
                    {formatIndonesianDate(record.digitalSignature.signedAt)}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Belum ditandatangani secara digital oleh Pimpinan.
                </p>
              )}

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <span className="text-slate-500">Tujuan Disposisi: </span>
                  <span className="font-medium text-slate-900">
                    {record.disposedTo || 'Belum ditentukan'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Instruksi Pimpinan: </span>
                  <p className="mt-0.5 text-slate-800">
                    {record.dispositionInstruction || '-'}
                  </p>
                </div>
                {record.handlerNotes && (
                  <div className="pt-1">
                    <span className="text-slate-500">Tanggapan Unit Pengolah: </span>
                    <p className="mt-0.5 text-slate-800">{record.handlerNotes}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-semibold text-slate-900">
                Informasi Pengarsipan &amp; Jadwal Retensi
              </h3>
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Status Arsip</span>
                  <span className="font-semibold text-slate-900">{record.archiveStatus}</span>
                </div>
                {record.forwardedToArchivistAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Diteruskan ke Arsiparis</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {formatIndonesianDate(record.forwardedToArchivistAt)}
                    </span>
                  </div>
                )}
                {record.archivedAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tanggal Pengarsipan</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {formatLongIndonesianDate(record.archivedAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Rentang Retensi</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {record.retentionStartYear}–{record.retentionEndYear} (
                    {Math.max(0, record.retentionEndYear - record.retentionStartYear)} thn)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Nasib Akhir</span>
                  <span className="font-medium text-slate-900">{record.finalFate}</span>
                </div>
                {record.proposedDestructionDate && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                    <div>
                      <p className="font-semibold">Jadwal Usulan Pemusnahan</p>
                      <p className="font-mono text-[11px]">
                        {formatLongIndonesianDate(record.proposedDestructionDate)}
                      </p>
                    </div>
                  </div>
                )}
                {record.archiveStatus === 'Dimusnahkan' && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-900">
                    <p className="font-semibold">Berita Acara Pemusnahan</p>
                    <p className="font-mono text-[11px]">
                      {record.destructionMinutesNumber || '-'} ·{' '}
                      {formatLongIndonesianDate(record.destroyedAt)}
                    </p>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-2">
                  <span className="text-slate-500">Catatan Arsiparis:</span>
                  <p className="mt-0.5 text-slate-700">{record.archivistNotes || '-'}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Dokumen Lampiran */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-semibold text-slate-900">
                File Dokumen &amp; Lampiran Surat
              </h3>
              {record.attachmentDataUrl && record.attachmentName && (
                <a
                  href={record.attachmentDataUrl}
                  download={record.attachmentName}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh ({record.attachmentName})
                </a>
              )}
            </div>

            {isImageAttachment && record.attachmentDataUrl ? (
              <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-3">
                <img
                  src={record.attachmentDataUrl}
                  alt={record.attachmentName || record.subject}
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-96 object-contain"
                />
              </div>
            ) : isPdfAttachment && record.attachmentDataUrl ? (
              <iframe
                src={record.attachmentDataUrl}
                title={record.attachmentName || record.subject}
                className="mt-4 h-96 w-full rounded-lg border border-slate-200"
              />
            ) : (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4">
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                <div className="text-xs text-slate-600">
                  <p className="font-medium text-slate-800">
                    {record.attachmentName
                      ? `Berkas terdaftar: ${record.attachmentName}`
                      : 'Surat ini belum memiliki pindaian dokumen eksternal.'}
                  </p>
                  <p className="mt-1">
                    Anda tetap dapat mencetak Lembar Kendali PDF otomatis melalui tombol di atas.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Riwayat Aktivitas Surat */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="border-b border-slate-100 pb-3 text-xs font-semibold text-slate-900">
            Riwayat Aktivitas &amp; Perubahan Status ({record.activityHistory.length})
          </h2>

          <ol className="mt-4 space-y-4">
            {record.activityHistory.map((entry) => (
              <li
                key={entry.id}
                className="relative border-b border-slate-100 pb-4 last:border-b-0 last:pb-0"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">{entry.action}</p>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                    {new Intl.DateTimeFormat('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(entry.timestamp))}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-blue-800">
                  {entry.actorName} ({entry.actorRole})
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  {entry.fromStatus === '-'
                    ? `Status awal: ${entry.toStatus}`
                    : `${entry.fromStatus} → ${entry.toStatus}`}
                </p>
                {entry.note && (
                  <p className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700">
                    {entry.note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};
