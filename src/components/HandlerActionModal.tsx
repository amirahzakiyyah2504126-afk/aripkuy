import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Loader2, Send, X } from 'lucide-react';
import { ArchiveRecord } from '../types/archive';

interface HandlerActionModalProps {
  record: ArchiveRecord | null;
  onClose: () => void;
  onSubmitAction: (
    id: string,
    payload: {
      action: 'accept' | 'progress' | 'complete';
      handlerNotes: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const HandlerActionModal: React.FC<HandlerActionModalProps> = ({
  record,
  onClose,
  onSubmitAction,
}) => {
  const [action, setAction] = useState<'accept' | 'progress' | 'complete'>('accept');
  const [handlerNotes, setHandlerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!record) return;
    setAction(
      record.workflowStatus === 'Menunggu Persetujuan Pengolah' ? 'accept' : 'complete'
    );
    setHandlerNotes(record.handlerNotes || '');
    setSubmitting(false);
    setErrorMsg('');
  }, [record]);

  if (!record) return null;

  const isWaitingApproval = record.workflowStatus === 'Menunggu Persetujuan Pengolah';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (action === 'complete' && !handlerNotes.trim()) {
      setErrorMsg('Tuliskan keterangan penyelesaian sebelum meneruskan surat ke Arsiparis.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const resp = await onSubmitAction(record.id, {
      action,
      handlerNotes: handlerNotes.trim(),
    });
    setSubmitting(false);

    if (!resp.ok) {
      setErrorMsg(resp.error || 'Gagal memperbarui status tindak lanjut.');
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
              Tindak Lanjut Disposisi (Unit Pengolah)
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
            aria-label="Tutup tindak lanjut"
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

          <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs">
            <p className="font-semibold text-slate-900">Instruksi Pimpinan:</p>
            <p className="mt-1 text-slate-700">
              {record.dispositionInstruction || 'Belum ada instruksi khusus.'}
            </p>
            {record.dispositionDeadline && (
              <p className="mt-1.5 font-mono text-[11px] text-amber-800">
                Batas Waktu: {record.dispositionDeadline}
              </p>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Pilih Langkah Tindak Lanjut
            </span>
            <div className="mt-2 space-y-2">
              {isWaitingApproval && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setAction('accept')}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                    action === 'accept'
                      ? 'border-blue-700 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0 text-blue-700" />
                  <div>
                    <div>Setujui Disposisi &amp; Mulai Proses</div>
                    <div className="text-[11px] font-normal text-slate-500">
                      Status berubah menjadi Sedang Diproses Pengolah
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => setAction('progress')}
                className={`flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  action === 'progress'
                    ? 'border-slate-900 bg-slate-100 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-slate-700" />
                <div>
                  <div>Simpan Progres Tindak Lanjut</div>
                  <div className="text-[11px] font-normal text-slate-500">
                    Catat perkembangan pengerjaan tanpa menutup disposisi
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setAction('complete')}
                className={`flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  action === 'complete'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Send className="h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <div>Selesaikan &amp; Teruskan ke Arsiparis</div>
                  <div className="text-[11px] font-normal text-slate-500">
                    Tugas selesai dan surat dikirim ke antrean pengelolaan Arsiparis
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tanggapan / Keterangan Tindak Lanjut{' '}
              {action === 'complete' && <span className="text-red-600">*</span>}
            </label>
            <textarea
              rows={3}
              value={handlerNotes}
              onChange={(e) => setHandlerNotes(e.target.value)}
              disabled={submitting}
              placeholder="Tuliskan hasil pelaksanaan, tindak lanjut, atau catatan penyelesaian untuk Arsiparis..."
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
                action === 'complete'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-slate-900 hover:bg-slate-800'
              } disabled:opacity-60`}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {submitting
                ? 'Memproses...'
                : action === 'complete'
                  ? 'Selesaikan & Teruskan ke Arsiparis'
                  : 'Simpan Status Tindak Lanjut'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
