import React, { useEffect, useState } from 'react';
import { FileUp, Loader2, Send, Save, Trash2, X } from 'lucide-react';
import { CLASSIFICATION_SUGGESTIONS } from '../data/seedArchives';
import { ArchiveRecord, LetterType, LetterUrgency } from '../types/archive';

export interface SecretaryLetterPayload {
  id?: string;
  type: LetterType;
  letterNumber: string;
  urgency: LetterUrgency;
  originOrDestination: string;
  classificationCode: string;
  subject: string;
  letterDate: string;
  receivedDate: string;
  bodyText: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  submitToLeader: boolean;
}

interface LetterFormModalProps {
  isOpen: boolean;
  initialType: LetterType;
  editingRecord: ArchiveRecord | null;
  onClose: () => void;
  onSubmit: (payload: SecretaryLetterPayload) => Promise<{ ok: boolean; error?: string }>;
}

export const LetterFormModal: React.FC<LetterFormModalProps> = ({
  isOpen,
  initialType,
  editingRecord,
  onClose,
  onSubmit,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [type, setType] = useState<LetterType>(initialType);
  const [letterNumber, setLetterNumber] = useState('');
  const [urgency, setUrgency] = useState<LetterUrgency>('Biasa');
  const [originOrDestination, setOriginOrDestination] = useState('');
  const [classificationCode, setClassificationCode] = useState('045');
  const [subject, setSubject] = useState('');
  const [letterDate, setLetterDate] = useState(todayIso);
  const [receivedDate, setReceivedDate] = useState(todayIso);
  const [bodyText, setBodyText] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState('');
  const [savingMode, setSavingMode] = useState<'draft' | 'submit' | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setSavingMode(null);
    setConfirmSubmitOpen(false);
    if (editingRecord) {
      setType(editingRecord.type);
      setLetterNumber(editingRecord.letterNumber);
      setUrgency(editingRecord.urgency);
      setOriginOrDestination(editingRecord.originOrDestination);
      setClassificationCode(editingRecord.classificationCode);
      setSubject(editingRecord.subject);
      setLetterDate(editingRecord.letterDate);
      setReceivedDate(editingRecord.receivedDate || editingRecord.letterDate);
      setBodyText(editingRecord.bodyText);
      setAttachmentName(editingRecord.attachmentName);
      setAttachmentDataUrl(editingRecord.attachmentDataUrl);
    } else {
      setType(initialType);
      setLetterNumber('');
      setUrgency('Biasa');
      setOriginOrDestination('');
      setClassificationCode('045');
      setSubject('');
      setLetterDate(todayIso);
      setReceivedDate(todayIso);
      setBodyText('');
      setAttachmentName(undefined);
      setAttachmentDataUrl(undefined);
    }
  }, [isOpen, editingRecord, initialType, todayIso]);

  if (!isOpen) return null;

  const isBusy = savingMode !== null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500 * 1024) {
      setFormError('Ukuran file maksimal 1,5 MB agar tersimpan stabil ke server.');
      return;
    }
    setFormError('');
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const buildPayload = (submitToLeader: boolean): SecretaryLetterPayload | null => {
    if (!letterNumber.trim() || !originOrDestination.trim() || !subject.trim() || !letterDate) {
      setFormError('Nomor surat, tanggal surat, pengirim/penerima, dan perihal wajib diisi.');
      return null;
    }
    return {
      id: editingRecord?.id,
      type,
      letterNumber: letterNumber.trim(),
      urgency,
      originOrDestination: originOrDestination.trim(),
      classificationCode: classificationCode.trim() || '005',
      subject: subject.trim(),
      letterDate,
      receivedDate: type === 'masuk' ? receivedDate || letterDate : letterDate,
      bodyText: bodyText.trim(),
      attachmentName,
      attachmentDataUrl,
      submitToLeader,
    };
  };

  const executeSave = async (submitToLeader: boolean) => {
    if (isBusy) return;
    const payload = buildPayload(submitToLeader);
    if (!payload) return;

    setFormError('');
    setSavingMode(submitToLeader ? 'submit' : 'draft');
    const result = await onSubmit(payload);
    setSavingMode(null);

    if (!result.ok) {
      setConfirmSubmitOpen(false);
      setFormError(result.error || 'Gagal menyimpan surat ke server. Data formulir tetap dipertahankan, silakan coba lagi.');
      return;
    }
    onClose();
  };

  const isImagePreview =
    attachmentDataUrl && attachmentDataUrl.startsWith('data:image/');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editingRecord
                ? editingRecord.workflowStatus === 'Perlu Revisi'
                  ? 'Perbaiki Surat (Catatan Revisi Pimpinan)'
                  : 'Edit Draft Surat'
                : 'Buat & Input Surat Baru'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Wewenang Sekretaris · Simpan sebagai draft atau kirim langsung ke Pimpinan untuk diperiksa.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
            aria-label="Tutup formulir surat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {editingRecord?.workflowStatus === 'Perlu Revisi' && editingRecord.revisionNotes && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
              <p className="font-semibold">Catatan Revisi Pimpinan:</p>
              <p className="mt-1">{editingRecord.revisionNotes}</p>
            </div>
          )}

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          {/* Kelompok 1: Jenis & Identitas Surat */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  1. Identitas &amp; Jenis Surat
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tentukan kategori surat masuk atau surat keluar beserta nomor resminya.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setType('masuk')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    type === 'masuk'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Surat Masuk
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setType('keluar')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    type === 'keluar'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Surat Keluar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nomor Surat <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={letterNumber}
                  onChange={(e) => setLetterNumber(e.target.value)}
                  placeholder={type === 'masuk' ? '005/SM-UM/XII/2026' : '024/SK-TU/XII/2026'}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  disabled={isBusy}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sifat / Urgensi Surat
                </label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as LetterUrgency)}
                  disabled={isBusy}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Biasa">Biasa</option>
                  <option value="Penting">Penting</option>
                  <option value="Segera">Segera</option>
                  <option value="Rahasia">Rahasia</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tanggal Surat <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  disabled={isBusy}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {type === 'masuk' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tanggal Diterima
                  </label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    disabled={isBusy}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kode Klasifikasi Awal
                  </label>
                  <select
                    value={classificationCode}
                    onChange={(e) => setClassificationCode(e.target.value)}
                    disabled={isBusy}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {CLASSIFICATION_SUGGESTIONS.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </section>

          {/* Kelompok 2: Pengirim / Penerima & Isi */}
          <section className="space-y-4 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-900">
              2. Pengirim / Penerima &amp; Pokok Isi Surat
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {type === 'masuk' ? 'Instansi Pengirim / Asal' : 'Instansi Penerima / Tujuan'}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={originOrDestination}
                  onChange={(e) => setOriginOrDestination(e.target.value)}
                  placeholder="Contoh: Dinas Pendidikan dan Kebudayaan Kota"
                  disabled={isBusy}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {type === 'masuk' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kode Klasifikasi Awal
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={classificationCode}
                      onChange={(e) => setClassificationCode(e.target.value)}
                      disabled={isBusy}
                      className="w-24 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <select
                      value=""
                      disabled={isBusy}
                      onChange={(e) => {
                        if (e.target.value) setClassificationCode(e.target.value);
                      }}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-600 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">Pilih referensi...</option>
                      {CLASSIFICATION_SUGGESTIONS.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Perihal Surat <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ringkasan perihal surat secara jelas dan singkat"
                disabled={isBusy}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Ringkasan / Isi Naskah Surat
              </label>
              <textarea
                rows={3}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Tuliskan isi pokok surat untuk memudahkan pemeriksaan Pimpinan..."
                disabled={isBusy}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </section>

          {/* Kelompok 3: Upload & Pratinjau File Surat */}
          <section className="space-y-3 border-t border-slate-100 pt-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                3. Lampiran File Surat (Opsional — PDF, JPG, PNG, maks. 1,5 MB)
              </h3>
              <p className="text-[11px] text-slate-500">
                File lampiran akan tampil pada pratinjau Pimpinan, Pengolah, dan Arsiparis.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-800">
                  {attachmentName || 'Belum ada file surat diunggah'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Format didukung: .pdf, .jpg, .jpeg, .png
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {attachmentName && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setAttachmentName(undefined);
                      setAttachmentDataUrl(undefined);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap">
                  <FileUp className="h-3.5 w-3.5" />
                  Pilih File
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileUpload}
                    disabled={isBusy}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {isImagePreview && attachmentDataUrl && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                <img
                  src={attachmentDataUrl}
                  alt={attachmentName || 'Pratinjau lampiran'}
                  className="mx-auto max-h-48 object-contain"
                />
              </div>
            )}
          </section>

          {confirmSubmitOpen && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-xs text-blue-950">
              <p className="font-semibold">Konfirmasi Pengiriman ke Pimpinan</p>
              <p className="mt-1 text-blue-900">
                Setelah dikirim, surat akan berstatus <span className="font-semibold">Menunggu Pemeriksaan Pimpinan</span> dan tidak dapat diedit bebas kecuali dikembalikan untuk revisi oleh Pimpinan. Lanjutkan?
              </p>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Periksa Kembali
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void executeSave(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingMode === 'submit' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Ya, Kirim ke Pimpinan
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Batal
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void executeSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {savingMode === 'draft' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {savingMode === 'draft' ? 'Menyimpan...' : 'Simpan Draft'}
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (!buildPayload(true)) return;
              setConfirmSubmitOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {savingMode === 'submit' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {savingMode === 'submit' ? 'Mengirim...' : 'Kirim ke Pimpinan'}
          </button>
        </div>
      </div>
    </div>
  );
};
