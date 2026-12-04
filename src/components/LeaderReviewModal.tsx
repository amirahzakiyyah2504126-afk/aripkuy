import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { ArchiveRecord } from '../types/archive';

interface LeaderReviewModalProps {
  record: ArchiveRecord | null;
  onClose: () => void;
  onSubmitReview: (
    id: string,
    payload: {
      decision: 'approve' | 'revise';
      signerName: string;
      note: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const LeaderReviewModal: React.FC<LeaderReviewModalProps> = ({
  record,
  onClose,
  onSubmitReview,
}) => {
  const [decision, setDecision] = useState<'approve' | 'revise'>('approve');
  const [signerName, setSignerName] = useState('Pimpinan Instansi');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!record) return;
    setDecision('approve');
    setSignerName(record.digitalSignature?.signerName || 'Pimpinan Instansi');
    setNote('');
    setSubmitting(false);
    setErrorMsg('');
  }, [record]);

  if (!record) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (decision === 'revise' && !note.trim()) {
      setErrorMsg('Catatan revisi wajib diisi saat mengembalikan surat ke Sekretaris.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const resp = await onSubmitReview(record.id, {
      decision,
      signerName: signerName.trim() || 'Pimpinan Instansi',
      note: note.trim(),
    });
    setSubmitting(false);

    if (!resp.ok) {
      setErrorMsg(resp.error || 'Gagal menyimpan hasil pemeriksaan surat.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pemeriksaan &amp; Persetujuan Surat
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {record.letterNumber} · {record.originOrDestination}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup pemeriksaan"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <p className="font-semibold text-slate-900">{record.subject}</p>
            <p className="mt-1 text-slate-600 line-clamp-3">
              {record.bodyText || 'Tidak ada ringkasan isi naskah.'}
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Keputusan Pemeriksaan Pimpinan
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDecision('approve')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  decision === 'approve'
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700" />
                <span>Setujui &amp; TTD Digital</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDecision('revise')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  decision === 'revise'
                    ? 'border-red-700 bg-red-50 text-red-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-red-700" />
                <span>Kembalikan Revisi</span>
              </button>
            </div>
          </div>

          {decision === 'approve' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Pejabat Penandatangan (Tanda Tangan Digital)
              </label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              {decision === 'approve'
                ? 'Catatan Persetujuan (Opsional)'
                : 'Alasan Penolakan / Catatan Revisi (Wajib)'}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={submitting}
              placeholder={
                decision === 'approve'
                  ? 'Contoh: Isi surat sudah sesuai, lanjutkan ke tahap disposisi.'
                  : 'Jelaskan bagian surat yang harus diperbaiki oleh Sekretaris...'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white whitespace-nowrap ${
                decision === 'approve'
                  ? 'bg-blue-700 hover:bg-blue-800'
                  : 'bg-red-700 hover:bg-red-800'
              } disabled:opacity-60`}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {submitting
                ? 'Menyimpan...'
                : decision === 'approve'
                  ? 'Sahkan & Tanda Tangani'
                  : 'Kembalikan ke Sekretaris'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
