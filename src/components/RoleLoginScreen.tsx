import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { ROLE_OPTIONS } from '../data/seedArchives';
import { UserRole } from '../types/archive';

export interface RoleAuthSession {
  token: string;
  roleId: UserRole;
  label: string;
  title: string;
  accountName: string;
  expiresAt?: number;
}

interface RoleLoginScreenProps {
  initialNotice?: string | null;
  onAuthenticated: (session: RoleAuthSession) => void;
}

const QUICK_ALIAS_MAP: Record<UserRole, string> = {
  sekretaris1: 'sekretaris',
  pimpinan1: 'pimpinan',
  pengolah1: 'pengolah',
  arsiparis1: 'arsiparis',
};

export const RoleLoginScreen: React.FC<RoleLoginScreenProps> = ({
  initialNotice,
  onAuthenticated,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('sekretaris1');
  const [accountName, setAccountName] = useState('sekretaris');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSelectRoleCard = (roleId: UserRole, shortAlias: string) => {
    setSelectedRole(roleId);
    setAccountName(shortAlias);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const resp = await fetch('/api/auth/login-role', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'ArsipHub',
        },
        body: JSON.stringify({
          accountName: accountName.trim(),
          password,
        }),
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        setErrorMsg(data?.error || 'Nama akun atau kata sandi peran salah.');
        return;
      }

      onAuthenticated({
        token: data.token,
        roleId: data.roleId,
        label: data.label,
        title: data.title,
        accountName: data.accountName,
        expiresAt: data.expiresAt,
      });
    } catch {
      setErrorMsg('Gagal terhubung ke server ArsipHub. Silakan coba kembali.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 sm:p-8">
        <div className="border-b border-slate-200 pb-5 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z" />
              <path d="M8 12h8M8 16h5" />
            </svg>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            ArsipHub
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Sistem Arsip &amp; Persuratan Terintegrasi
          </p>
        </div>

        {initialNotice && !errorMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{initialNotice}</span>
          </div>
        )}

        <div className="mt-5">
          <span className="block text-[11px] font-semibold text-slate-600">
            Pilih Peran Pengguna
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {ROLE_OPTIONS.map((role) => {
              const isSelected = selectedRole === role.id;
              const alias = QUICK_ALIAS_MAP[role.id];
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => handleSelectRoleCard(role.id, alias)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{role.label}</div>
                  <div
                    className={`mt-0.5 font-mono text-[11px] ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {alias}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Nama Akun
            </label>
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="sekretaris / pimpinan / pengolah / arsiparis"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700">
                Kata Sandi
              </label>
              <span className="text-[11px] text-slate-500">
                Sandi awal: <span className="font-mono font-semibold">123</span>
              </span>
            </div>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-10 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label="Tampilkan atau sembunyikan sandi"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
