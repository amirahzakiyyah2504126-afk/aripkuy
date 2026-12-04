export type LetterType = 'masuk' | 'keluar';

export type LetterUrgency = 'Biasa' | 'Penting' | 'Segera' | 'Rahasia';

export type ProcessStatus =
  | 'Menunggu Disposisi'
  | 'Sedang Diproses'
  | 'Selesai'
  | 'Diarsipkan';

export type WorkflowStatus =
  | 'Draft'
  | 'Menunggu Pemeriksaan Pimpinan'
  | 'Perlu Revisi'
  | 'Disetujui Pimpinan'
  | 'Menunggu Disposisi'
  | 'Menunggu Persetujuan Pengolah'
  | 'Sedang Diproses Pengolah'
  | 'Selesai Diproses'
  | 'Menunggu Pengelolaan Arsip'
  | 'Dalam Pengelolaan Arsip'
  | 'Dalam Masa Retensi'
  | 'Jadwal Usulan Pemusnahan'
  | 'Selesai Diarsipkan';

export type ArchiveStatus = 'Aktif' | 'Inaktif' | 'Diperbaiki' | 'Dimusnahkan';

export type FinalFate = 'Musnah' | 'Permanen' | 'Dinilai Kembali';

export type UserRole = 'sekretaris1' | 'pimpinan1' | 'pengolah1' | 'arsiparis1';

export type ReportScope =
  | 'semua'
  | 'masuk'
  | 'keluar'
  | 'disposisi'
  | 'dimusnahkan';

export interface DigitalSignatureInfo {
  signerName: string;
  signerRole: UserRole;
  signedAt: string;
  signatureId: string;
  note?: string;
}

export interface ActivityLogEntry {
  id: string;
  letterId: string;
  letterNumber: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  action: string;
  fromStatus: WorkflowStatus | '-';
  toStatus: WorkflowStatus;
  note?: string;
}

export interface AppNotification {
  id: string;
  targetRole: UserRole;
  letterId: string;
  letterNumber: string;
  subject: string;
  title: string;
  message: string;
  actorLabel: string;
  actorRole: UserRole;
  createdAt: string;
  isRead: boolean;
}

export interface ArchiveRecord {
  id: string;
  type: LetterType;
  letterNumber: string;
  subject: string;
  originOrDestination: string;
  letterDate: string; // YYYY-MM-DD
  receivedDate: string; // YYYY-MM-DD
  classificationCode: string;
  urgency: LetterUrgency;
  bodyText: string;
  attachmentName?: string;
  attachmentDataUrl?: string;

  // Alur Kerja Terintegrasi & Tanda Tangan
  workflowStatus: WorkflowStatus;
  revisionNotes?: string;
  digitalSignature?: DigitalSignatureInfo;
  activityHistory: ActivityLogEntry[];

  // Disposisi & Tindak Lanjut
  disposedTo: string;
  dispositionDate: string;
  dispositionPriority?: LetterUrgency;
  dispositionDeadline?: string;
  dispositionAcceptedAt?: string;
  forwardedToArchivistAt?: string;
  handlerNotes?: string;
  processStatus: ProcessStatus;
  dispositionInstruction: string;

  // Jadwal Retensi & Penyusutan Arsip
  classificationName?: string;
  storageLocation?: string;
  storageCode?: string;
  archivedAt?: string; // YYYY-MM-DD
  retentionStartYear: number;
  retentionEndYear: number;
  proposedDestructionDate?: string; // YYYY-MM-DD (Penanda usulan pemusnahan, tidak menghapus otomatis)
  finalFate: FinalFate;
  archiveStatus: ArchiveStatus;
  archivistNotes: string;
  destroyedAt?: string; // YYYY-MM-DD
  destructionMinutesNumber?: string;

  createdBy: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface ReportConfig {
  scope: ReportScope;
  dateFrom: string;
  dateTo: string;
  includeReadyToDestroyInDestroyedSection: boolean;
  institutionName: string;
  unitName: string;
  institutionAddress: string;
  city: string;
  reportNumber: string;
  leaderName: string;
  leaderNip: string;
  archivistName: string;
  archivistNip: string;
}

export interface RoleOption {
  id: UserRole;
  label: string;
  title: string;
  accountName: string;
}
