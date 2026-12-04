import React, { useEffect, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { DISPOSITION_TARGETS } from '../data/seedArchives';
import { ArchiveRecord, LetterUrgency } from '../types/archive';

interface DispositionModalProps {
  record: ArchiveRecord | null;
  onClose: () => void;
  onSaveDisposition: (
    id: string,
    payload: {
      disposedTo: string;
      dispositionDate: string;
      dispositionPriority: LetterUrgency;
      dispositionDeadline?: string;
      dispositionInstruction: string;
      signerName: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const DispositionModal: React.FC<DispositionModalProps> = ({
  record,
  onClose,
  onSaveDisposition,
}) => {
  const [disposedTo, setDisposedTo] = useState(DISPOSITION_TARGETS[0]);
  const [dispositionDate, setDispositionDate] = useState('');
  const [dispositionPriority, setDispositionPriority] = useState<LetterUrgency>('Biasa');
  const [dispositionDeadline, setDispositionDeadline] = useState('');
  const [dispositionInstruction, setDispositionInstruction] = useState('');
  const [signerName, setSignerName] = useState('Pimpinan Instansi');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!record) return;
    setDisposedTo(
      record.disposedTo && DISPOSITION_TARGETS.includes(record.disposedTo)
        ? record.disposedTo
        : DISPOSITION_TARGETS[0]
    );
    setDispositionDate(record.dispositionDate || new Date().toISOString().slice(0, 10));
    setDispositionPriority(record.dispositionPriority || record.urgency || 'Biasa');
    setDispositionDeadline(record.dispositionDeadline || '');
    setDispositionInstruction(record.dispositionInstruction || '');
    setSignerName(record.digitalSignature?.signerName || 'Pimpinan Instansi');
    setSubmitting(false);
    setErrorMsg('');
  }, [record]);

  if (!record) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!disposedTo.trim() || !dispositionInstruction.trim()) {
      setErrorMsg('Tujuan disposisi dan instruksi pimpinan wajib diisi.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const resp = await onSaveDisposition(record.id, {
      disposedTo,
      dispositionDate,
      dispositionPriority,
      dispositionDeadline: dispositionDeadline || undefined,
      dispositionInstruction: dispositionInstruction.trim(),
      signerName: signerName.trim() || 'Pimpinan Instansi',
    });
    setSubmitting(false);

    if (!resp.ok) {
      setErrorMsg(resp.error || 'Gagal menerbitkan disposisi surat.');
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
              Terbitkan Disposisi Pimpinan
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
            aria-label="Tutup disposisi"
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

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Perihal:</span> {record.subject}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tujuan Disposisi (Pengolah) <span className="text-red-600">*</span>
              </label>
              <select
                value={disposedTo}
                onChange={(e) => setDisposedTo(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {DISPOSITION_TARGETS.map((target) => (
                  <option key={target} value={target}>
                    {target}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Prioritas Tindak Lanjut
              </label>
              <select
                value={dispositionPriority}
                onChange={(e) => setDispositionPriority(e.target.value as LetterUrgency)}
                disabled={submitting}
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
                Tanggal Disposisi
              </label>
              <input
                type="date"
                value={dispositionDate}
                onChange={(e) => setDispositionDate(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Batas Waktu Tindak Lanjut (Opsional)
              </label>
              <input
                type="date"
                value={dispositionDeadline}
                onChange={(e) => setDispositionDeadline(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {!record.digitalSignature && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pengesahan Tanda Tangan Digital Pimpinan
              </label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Instruksi / Arahan Pimpinan <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={3}
              value={dispositionInstruction}
              onChange={(e) => setDispositionInstruction(e.target.value)}
              disabled={submitting}
              placeholder="Tuliskan instruksi kerja atau arahan resmi kepada Unit Pengolah..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              required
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {submitting ? 'Mengirim Disposisi...' : 'Kirim Disposisi ke Pengolah'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
