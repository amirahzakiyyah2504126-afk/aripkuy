import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ROLE_OPTIONS } from '../data/seedArchives';
import { UserRole } from '../types/archive';
import { apiRequest } from '../utils/apiClient';

interface ChangePasswordModalProps {
  isOpen: boolean;
  currentRole: UserRole;
  authToken: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  currentRole,
  authToken,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const activeRoleObj = ROLE_OPTIONS.find((r) => r.id === currentRole);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (newPassword.trim().length < 3) {
      setErrorMsg('Kata sandi baru minimal 3 karakter.');
      return;
    }

    setSubmitting(true);
    const resp = await apiRequest<{ message?: string }>('/api/auth/change-password', {
      method: 'POST',
      token: authToken,
      body: {
        targetRoleId: currentRole,
        currentPassword,
        newPassword,
      },
    });
    setSubmitting(false);

    if (!resp.ok) {
      setErrorMsg(resp.error || 'Gagal memperbarui kata sandi.');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    onSuccess(resp.data?.message || 'Kata sandi akun berhasil diubah.');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ubah Kata Sandi Akun
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeRoleObj?.label} ({currentRole}) · Tersimpan terenkripsi di server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal ubah sandi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            Akun aktif: <span className="font-semibold text-slate-900">{activeRoleObj?.label}</span>{' '}
            (<span className="font-mono">{currentRole}</span>)
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Kata Sandi Saat Ini
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan sandi saat ini"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Kata Sandi Baru (minimal 3 karakter)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Sandi baru"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Sandi Baru'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
