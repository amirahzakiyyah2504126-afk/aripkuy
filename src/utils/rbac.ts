import type { ArchiveRecord, UserRole, WorkflowStatus } from '../types/archive';

export type NavSectionId =
  | 'dashboard'
  | 'buat_surat'
  | 'daftar_surat'
  | 'pemeriksaan'
  | 'disposisi'
  | 'tugas_pengolah'
  | 'selesai_pengolah'
  | 'antrean_arsip'
  | 'kelola_arsip'
  | 'retensi'
  | 'laporan'
  | 'aktivitas';

export interface RoleMenuItem {
  id: NavSectionId;
  label: string;
  group: 'Utama' | 'Alur Kerja' | 'Pelaporan';
}

export const ROLE_NAV_MENUS: Record<UserRole, RoleMenuItem[]> = {
  sekretaris1: [
    { id: 'dashboard', label: 'Dashboard', group: 'Utama' },
    { id: 'buat_surat', label: 'Buat Surat Baru', group: 'Alur Kerja' },
    { id: 'daftar_surat', label: 'Daftar Surat & Status', group: 'Alur Kerja' },
    { id: 'laporan', label: 'Laporan & Ekspor', group: 'Pelaporan' },
    { id: 'aktivitas', label: 'Riwayat Aktivitas', group: 'Pelaporan' },
  ],
  pimpinan1: [
    { id: 'dashboard', label: 'Dashboard', group: 'Utama' },
    { id: 'pemeriksaan', label: 'Pemeriksaan & Persetujuan', group: 'Alur Kerja' },
    { id: 'disposisi', label: 'Disposisi Surat', group: 'Alur Kerja' },
    { id: 'laporan', label: 'Monitoring & Laporan', group: 'Pelaporan' },
    { id: 'aktivitas', label: 'Riwayat Aktivitas', group: 'Pelaporan' },
  ],
  pengolah1: [
    { id: 'dashboard', label: 'Dashboard', group: 'Utama' },
    { id: 'tugas_pengolah', label: 'Tugas Disposisi', group: 'Alur Kerja' },
    { id: 'selesai_pengolah', label: 'Selesai & Arsip', group: 'Alur Kerja' },
    { id: 'aktivitas', label: 'Riwayat Aktivitas', group: 'Pelaporan' },
  ],
  arsiparis1: [
    { id: 'dashboard', label: 'Dashboard', group: 'Utama' },
    { id: 'antrean_arsip', label: 'Antrean Pengarsipan', group: 'Alur Kerja' },
    { id: 'kelola_arsip', label: 'Klasifikasi & Penyimpanan', group: 'Alur Kerja' },
    { id: 'retensi', label: 'Retensi & Pemusnahan', group: 'Alur Kerja' },
    { id: 'laporan', label: 'Laporan & Ekspor', group: 'Pelaporan' },
    { id: 'aktivitas', label: 'Riwayat Aktivitas', group: 'Pelaporan' },
  ],
};

export function isSectionAllowedForRole(role: UserRole, section: NavSectionId): boolean {
  return ROLE_NAV_MENUS[role].some((item) => item.id === section);
}

export function getDefaultSectionForRole(_role: UserRole): NavSectionId {
  return 'dashboard';
}

// Strict Frontend Permission Helpers (mirrored & enforced by serverApp.ts)
export function canRoleCreateLetter(role: UserRole): boolean {
  return role === 'sekretaris1';
}

export function canRoleEditLetter(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'sekretaris1' &&
    (record.workflowStatus === 'Draft' || record.workflowStatus === 'Perlu Revisi')
  );
}

export function canRoleDeleteLetter(role: UserRole, record: ArchiveRecord): boolean {
  return role === 'sekretaris1' && record.workflowStatus === 'Draft';
}

export function canRoleSubmitToLeader(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'sekretaris1' &&
    (record.workflowStatus === 'Draft' || record.workflowStatus === 'Perlu Revisi')
  );
}

export function canRoleReviewLetter(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'pimpinan1' &&
    (record.workflowStatus === 'Menunggu Pemeriksaan Pimpinan' ||
      record.workflowStatus === 'Menunggu Disposisi')
  );
}

export function canRoleDisposeLetter(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'pimpinan1' &&
    (record.workflowStatus === 'Menunggu Pemeriksaan Pimpinan' ||
      record.workflowStatus === 'Menunggu Disposisi' ||
      record.workflowStatus === 'Disetujui Pimpinan')
  );
}

export function canRoleHandleDisposition(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'pengolah1' &&
    (record.workflowStatus === 'Menunggu Persetujuan Pengolah' ||
      record.workflowStatus === 'Sedang Diproses Pengolah')
  );
}

export function canRoleManageArchive(role: UserRole, record: ArchiveRecord): boolean {
  return (
    role === 'arsiparis1' &&
    (record.workflowStatus === 'Selesai Diproses' ||
      record.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
      record.workflowStatus === 'Dalam Pengelolaan Arsip' ||
      record.workflowStatus === 'Dalam Masa Retensi' ||
      record.workflowStatus === 'Jadwal Usulan Pemusnahan' ||
      record.workflowStatus === 'Selesai Diarsipkan')
  );
}

export function canRoleAccessReports(role: UserRole): boolean {
  return role === 'sekretaris1' || role === 'pimpinan1' || role === 'arsiparis1';
}

export interface WorkflowBadgeStyle {
  text: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
}

export function getWorkflowStatusStyle(status: WorkflowStatus): WorkflowBadgeStyle {
  switch (status) {
    case 'Draft':
      return {
        text: 'Draft',
        textClass: 'text-slate-700',
        bgClass: 'bg-slate-100',
        borderClass: 'border-slate-200',
      };
    case 'Menunggu Pemeriksaan Pimpinan':
    case 'Menunggu Disposisi':
      return {
        text: status,
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50',
        borderClass: 'border-amber-200',
      };
    case 'Perlu Revisi':
      return {
        text: 'Perlu Revisi',
        textClass: 'text-red-800',
        bgClass: 'bg-red-50',
        borderClass: 'border-red-200',
      };
    case 'Disetujui Pimpinan':
      return {
        text: 'Disetujui Pimpinan',
        textClass: 'text-blue-800',
        bgClass: 'bg-blue-50',
        borderClass: 'border-blue-200',
      };
    case 'Menunggu Persetujuan Pengolah':
      return {
        text: 'Menunggu Persetujuan Pengolah',
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50',
        borderClass: 'border-amber-200',
      };
    case 'Sedang Diproses Pengolah':
      return {
        text: 'Sedang Diproses Pengolah',
        textClass: 'text-blue-800',
        bgClass: 'bg-blue-50',
        borderClass: 'border-blue-200',
      };
    case 'Selesai Diproses':
    case 'Menunggu Pengelolaan Arsip':
      return {
        text: status,
        textClass: 'text-teal-800',
        bgClass: 'bg-teal-50',
        borderClass: 'border-teal-200',
      };
    case 'Dalam Pengelolaan Arsip':
    case 'Dalam Masa Retensi':
      return {
        text: status,
        textClass: 'text-emerald-800',
        bgClass: 'bg-emerald-50',
        borderClass: 'border-emerald-200',
      };
    case 'Jadwal Usulan Pemusnahan':
      return {
        text: 'Jadwal Usulan Pemusnahan',
        textClass: 'text-amber-900',
        bgClass: 'bg-amber-100/70',
        borderClass: 'border-amber-300',
      };
    case 'Selesai Diarsipkan':
      return {
        text: 'Selesai Diarsipkan',
        textClass: 'text-slate-800',
        bgClass: 'bg-slate-100',
        borderClass: 'border-slate-300',
      };
  }
}

export function getWorkflowStageIndex(status: WorkflowStatus): 0 | 1 | 2 | 3 {
  switch (status) {
    case 'Draft':
    case 'Perlu Revisi':
      return 0; // Sekretaris
    case 'Menunggu Pemeriksaan Pimpinan':
    case 'Disetujui Pimpinan':
    case 'Menunggu Disposisi':
      return 1; // Pimpinan
    case 'Menunggu Persetujuan Pengolah':
    case 'Sedang Diproses Pengolah':
    case 'Selesai Diproses':
      return 2; // Pengolah
    case 'Menunggu Pengelolaan Arsip':
    case 'Dalam Pengelolaan Arsip':
    case 'Dalam Masa Retensi':
    case 'Jadwal Usulan Pemusnahan':
    case 'Selesai Diarsipkan':
      return 3; // Arsiparis
  }
}
