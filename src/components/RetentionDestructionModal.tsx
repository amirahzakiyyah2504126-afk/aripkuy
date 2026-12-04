import React, { useEffect, useState } from 'react';
import { Archive, CalendarClock, Loader2, X } from 'lucide-react';
import {
  CLASSIFICATION_SUGGESTIONS,
  resolveClassificationName,
} from '../data/seedArchives';
import { ArchiveRecord, ArchiveStatus, FinalFate } from '../types/archive';

interface RetentionDestructionModalProps {
  record: ArchiveRecord | null;
  defaultAction?: 'edit' | 'destroy';
  onClose: () => void;
  onSaveRetention: (
    id: string,
    payload: {
      classificationCode: string;
      classificationName: string;
      storageLocation: string;
      storageCode?: string;
      archivedAt: string;
      retentionStartYear: number;
      retentionEndYear: number;
      finalFate: FinalFate;
      archiveStatus: ArchiveStatus;
      proposedDestructionDate?: string;
      workflowAction: 'manage' | 'retention' | 'schedule_destruction' | 'finalize';
      archivistNotes: string;
      destroyedAt?: string;
      destructionMinutesNumber?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const RetentionDestructionModal: React.FC<RetentionDestructionModalProps> = ({
  record,
  defaultAction = 'edit',
  onClose,
  onSaveRetention,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [classificationCode, setClassificationCode] = useState('045');
  const [classificationName, setClassificationName] = useState('Kearsipan & Tata Naskah');
  const [storageLocation, setStorageLocation] = useState('');
  const [storageCode, setStorageCode] = useState('');
  const [archivedAt, setArchivedAt] = useState(todayIso);
  const [retentionStartYear, setRetentionStartYear] = useState(2026);
  const [retentionEndYear, setRetentionEndYear] = useState(2031);
  const [finalFate, setFinalFate] = useState<FinalFate>('Musnah');
  const [archiveStatus, setArchiveStatus] = useState<ArchiveStatus>('Aktif');
  const [proposedDestructionDate, setProposedDestructionDate] = useState('');
  const [workflowAction, setWorkflowAction] = useState<
    'manage' | 'retention' | 'schedule_destruction' | 'finalize'
  >('finalize');
  const [archivistNotes, setArchivistNotes] = useState('');
  const [destroyedAt, setDestroyedAt] = useState(todayIso);
  const [destructionMinutesNumber, setDestructionMinutesNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!record) return;
    const code = record.classificationCode || '045';
    setClassificationCode(code);
    setClassificationName(resolveClassificationName(code, record.classificationName));
    setStorageLocation(record.storageLocation || 'Rak Arsip A-01 / Boks 01');
    setStorageCode(record.storageCode || 'RAK-A01-B01');
    setArchivedAt(record.archivedAt || todayIso);
    setRetentionStartYear(record.retentionStartYear);
    setRetentionEndYear(record.retentionEndYear);
    setFinalFate(record.finalFate);
    setArchiveStatus(defaultAction === 'destroy' ? 'Dimusnahkan' : record.archiveStatus);
    setProposedDestructionDate(
      record.proposedDestructionDate || `${record.retentionEndYear}-12-31`
    );
    const isFromQueue =
      record.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
      record.workflowStatus === 'Selesai Diproses';
    setWorkflowAction(
      defaultAction === 'destroy'
        ? 'finalize'
        : isFromQueue
          ? 'finalize'
          : record.workflowStatus === 'Jadwal Usulan Pemusnahan'
            ? 'schedule_destruction'
            : record.workflowStatus === 'Dalam Masa Retensi'
              ? 'retention'
              : record.workflowStatus === 'Dalam Pengelolaan Arsip'
                ? 'manage'
                : 'finalize'
    );
    setArchivistNotes(record.archivistNotes || '');
    setDestroyedAt(record.destroyedAt || todayIso);
    setDestructionMinutesNumber(
      record.destructionMinutesNumber ||
        `BA-MUSNAH/${String(Math.floor(100 + Math.random() * 899))}/XII/2026`
    );
    setSubmitting(false);
    setErrorMsg('');
  }, [record, defaultAction, todayIso]);

  if (!record) return null;

  const isQueueProcessing =
    record.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
    record.workflowStatus === 'Selesai Diproses';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!classificationCode.trim()) {
      setErrorMsg('Kode klasifikasi arsip wajib diisi.');
      return;
    }
    if (!storageLocation.trim()) {
      setErrorMsg('Lokasi penyimpanan arsip wajib diisi.');
      return;
    }
    if (!archivedAt) {
      setErrorMsg('Tanggal pengarsipan wajib diisi.');
      return;
    }
    if (retentionEndYear < retentionStartYear) {
      setErrorMsg('Tahun akhir retensi harus lebih besar atau sama dengan tahun awal.');
      return;
    }
    if (workflowAction === 'schedule_destruction' && !proposedDestructionDate) {
      setErrorMsg('Tanggal usulan pemusnahan wajib diisi.');
      return;
    }
    if (archiveStatus === 'Dimusnahkan' && !destructionMinutesNumber.trim()) {
      setErrorMsg('Nomor Berita Acara Pemusnahan wajib diisi jika status Dimusnahkan.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const resp = await onSaveRetention(record.id, {
      classificationCode: classificationCode.trim(),
      classificationName: resolveClassificationName(classificationCode, classificationName),
      storageLocation: storageLocation.trim(),
      storageCode: storageCode.trim() || undefined,
      archivedAt,
      retentionStartYear,
      retentionEndYear,
      finalFate,
      archiveStatus,
      proposedDestructionDate:
        workflowAction === 'schedule_destruction' || proposedDestructionDate
          ? proposedDestructionDate
          : undefined,
      workflowAction: archiveStatus === 'Dimusnahkan' ? 'finalize' : workflowAction,
      archivistNotes: archivistNotes.trim(),
      destroyedAt: archiveStatus === 'Dimusnahkan' ? destroyedAt : undefined,
      destructionMinutesNumber:
        archiveStatus === 'Dimusnahkan' ? destructionMinutesNumber.trim() : undefined,
    });
    setSubmitting(false);

    if (!resp.ok) {
      setErrorMsg(resp.error || 'Gagal menyimpan pengelolaan arsip.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isQueueProcessing
                ? 'Proses Pengarsipan, Klasifikasi & Penyimpanan'
                : 'Kelola Klasifikasi, Penyimpanan & Retensi Arsip'}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {record.letterNumber} · {record.subject}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal arsiparis"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-4 px-6 py-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Bagian 1: Klasifikasi Arsip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kode Klasifikasi Arsip <span className="text-red-600">*</span>
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={classificationCode}
                  onChange={(e) => setClassificationCode(e.target.value)}
                  disabled={submitting}
                  className="w-24 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
                <select
                  value=""
                  disabled={submitting}
                  onChange={(e) => {
                    if (e.target.value) {
                      setClassificationCode(e.target.value);
                      setClassificationName(resolveClassificationName(e.target.value));
                    }
                  }}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-600 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Pilih referensi...</option>
                  {CLASSIFICATION_SUGGESTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama / Klasifikasi Arsip <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={classificationName}
                onChange={(e) => setClassificationName(e.target.value)}
                disabled={submitting}
                placeholder="Contoh: Kearsipan & Tata Naskah"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>
          </div>

          {/* Bagian 2: Lokasi, Kode Penyimpanan & Tanggal Pengarsipan */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Lokasi Penyimpanan <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                disabled={submitting}
                placeholder="Lemari B-02 / Boks 08"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kode Penyimpanan / Boks
              </label>
              <input
                type="text"
                value={storageCode}
                onChange={(e) => setStorageCode(e.target.value)}
                disabled={submitting}
                placeholder="Contoh: RAK-A01-B01"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tanggal Pengarsipan <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                value={archivedAt}
                onChange={(e) => setArchivedAt(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>
          </div>

          {/* Bagian 3: Masa Retensi */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tahun Awal Retensi
              </label>
              <input
                type="number"
                value={retentionStartYear}
                onChange={(e) => setRetentionStartYear(Number(e.target.value))}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tahun Akhir Retensi
              </label>
              <input
                type="number"
                value={retentionEndYear}
                onChange={(e) => setRetentionEndYear(Number(e.target.value))}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Masa Simpan Total
              </label>
              <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 tabular-nums">
                {Math.max(0, retentionEndYear - retentionStartYear)} tahun
              </div>
            </div>
          </div>

          {/* Bagian 4: Status Arsip & Nasib Akhir */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Status Fisik Arsip
              </label>
              <select
                value={archiveStatus}
                onChange={(e) => setArchiveStatus(e.target.value as ArchiveStatus)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Aktif">Aktif</option>
                <option value="Inaktif">Inaktif</option>
                <option value="Diperbaiki">Diperbaiki (Restorasi)</option>
                <option value="Dimusnahkan">Dimusnahkan (Dengan Berita Acara)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nasib Akhir Arsip
              </label>
              <select
                value={finalFate}
                onChange={(e) => setFinalFate(e.target.value as FinalFate)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Musnah">Musnah</option>
                <option value="Permanen">Permanen</option>
                <option value="Dinilai Kembali">Dinilai Kembali</option>
              </select>
            </div>
          </div>

          {archiveStatus !== 'Dimusnahkan' && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
              <div className="flex items-start gap-2">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                <div className="text-xs text-amber-950">
                  <p className="font-semibold">Status Pengarsipan &amp; Jadwal Usulan Pemusnahan</p>
                  <p className="mt-0.5 text-[11px] text-amber-900">
                    Setelah disimpan, surat otomatis berpindah dari Antrean Pengarsipan ke menu Klasifikasi &amp; Penyimpanan serta Retensi &amp; Pemusnahan tanpa menghapus arsip secara otomatis.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Status Pengarsipan
                  </label>
                  <select
                    value={workflowAction}
                    onChange={(e) =>
                      setWorkflowAction(
                        e.target.value as
                          | 'manage'
                          | 'retention'
                          | 'schedule_destruction'
                          | 'finalize'
                      )
                    }
                    disabled={submitting}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="finalize">Selesai Diarsipkan (Masuk Klasifikasi &amp; Penyimpanan)</option>
                    <option value="retention">Dalam Masa Retensi (Terjadwal JRA)</option>
                    <option value="manage">Dalam Pengelolaan Arsip</option>
                    <option value="schedule_destruction">Jadwal Usulan Pemusnahan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Tanggal Dapat Diusulkan Musnah
                  </label>
                  <input
                    type="date"
                    value={proposedDestructionDate}
                    onChange={(e) => setProposedDestructionDate(e.target.value)}
                    disabled={submitting}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {archiveStatus === 'Dimusnahkan' && (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-red-200 bg-red-50/70 p-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-red-900">
                  Nomor Berita Acara Pemusnahan <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={destructionMinutesNumber}
                  onChange={(e) => setDestructionMinutesNumber(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-lg border border-red-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-red-900">
                  Tanggal Pelaksanaan Pemusnahan
                </label>
                <input
                  type="date"
                  value={destroyedAt}
                  onChange={(e) => setDestroyedAt(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-lg border border-red-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Catatan Pengelolaan Arsiparis
            </label>
            <textarea
              rows={3}
              value={archivistNotes}
              onChange={(e) => setArchivistNotes(e.target.value)}
              disabled={submitting}
              placeholder="Catat kondisi fisik, pemberkasan, penjadwalan retensi, atau keterangan berita acara..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 ${
                archiveStatus === 'Dimusnahkan'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-slate-900 hover:bg-slate-800'
              } disabled:opacity-60`}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
              {submitting
                ? 'Menyimpan...'
                : archiveStatus === 'Dimusnahkan'
                  ? 'Catat Berita Acara Pemusnahan'
                  : isQueueProcessing
                    ? 'Simpan & Arsipkan Surat'
                    : 'Simpan Pengelolaan Arsip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
