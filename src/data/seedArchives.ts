import type {
  ActivityLogEntry,
  ArchiveRecord,
  ProcessStatus,
  ReportConfig,
  RoleOption,
  UserRole,
  WorkflowStatus,
} from '../types/archive.ts';

export const CURRENT_ARCHIVE_YEAR = 2026;

export const ROLE_OPTIONS: RoleOption[] = [
  {
    id: 'sekretaris1',
    label: 'Sekretaris',
    title: 'Pembuatan, Registrasi & Pengiriman Surat',
    accountName: 'sekretaris1',
  },
  {
    id: 'pimpinan1',
    label: 'Pimpinan',
    title: 'Pemeriksaan, Tanda Tangan Digital & Disposisi',
    accountName: 'pimpinan1',
  },
  {
    id: 'pengolah1',
    label: 'Unit Pengolah',
    title: 'Pelaksanaan & Penyelesaian Disposisi',
    accountName: 'pengolah1',
  },
  {
    id: 'arsiparis1',
    label: 'Arsiparis',
    title: 'Klasifikasi, Retensi & Usulan Pemusnahan Arsip',
    accountName: 'arsiparis1',
  },
];

export const DISPOSITION_TARGETS = [
  'Unit Pengolah (pengolah1)',
  'Bagian Umum & Kepegawaian (pengolah1)',
  'Bagian Keuangan & Program (pengolah1)',
  'Tim Teknis Kearsipan (pengolah1)',
];

export const CLASSIFICATION_SUGGESTIONS = [
  { code: '005', label: '005 — Undangan & Rapat Dinas' },
  { code: '045', label: '045 — Kearsipan & Tata Naskah' },
  { code: '421', label: '421 — Pendidikan & Kurikulum' },
  { code: '800', label: '800 — Kepegawaian & SDM' },
  { code: '900', label: '900 — Keuangan & Anggaran' },
  { code: '027', label: '027 — Pengadaan Barang & Jasa' },
  { code: '180', label: '180 — Hukum & Peraturan' },
];

export function resolveClassificationName(code?: string, customName?: string): string {
  if (customName && customName.trim()) return customName.trim();
  const normalized = (code || '').trim();
  const prefix = normalized.split('.')[0];
  const matched =
    CLASSIFICATION_SUGGESTIONS.find((c) => c.code === normalized) ||
    CLASSIFICATION_SUGGESTIONS.find((c) => c.code === prefix);
  if (matched) {
    const parts = matched.label.split('—');
    return (parts[1] || matched.label).trim();
  }
  return normalized ? `Klasifikasi ${normalized}` : 'Tata Usaha & Kearsipan';
}

export function isReadyForDestruction(record: Pick<ArchiveRecord, 'archiveStatus' | 'finalFate' | 'retentionEndYear'>): boolean {
  return (
    record.archiveStatus !== 'Dimusnahkan' &&
    record.finalFate === 'Musnah' &&
    record.retentionEndYear <= CURRENT_ARCHIVE_YEAR
  );
}

export function deriveProcessStatusFromWorkflow(workflowStatus: WorkflowStatus): ProcessStatus {
  switch (workflowStatus) {
    case 'Draft':
    case 'Menunggu Pemeriksaan Pimpinan':
    case 'Perlu Revisi':
    case 'Disetujui Pimpinan':
    case 'Menunggu Disposisi':
      return 'Menunggu Disposisi';
    case 'Menunggu Persetujuan Pengolah':
    case 'Sedang Diproses Pengolah':
      return 'Sedang Diproses';
    case 'Selesai Diproses':
    case 'Menunggu Pengelolaan Arsip':
      return 'Selesai';
    case 'Dalam Pengelolaan Arsip':
    case 'Dalam Masa Retensi':
    case 'Jadwal Usulan Pemusnahan':
    case 'Selesai Diarsipkan':
      return 'Diarsipkan';
  }
}

const ROLE_LABEL_LOOKUP: Record<UserRole, string> = {
  sekretaris1: 'Sekretaris',
  pimpinan1: 'Pimpinan',
  pengolah1: 'Unit Pengolah',
  arsiparis1: 'Arsiparis',
};

export function inferLegacyWorkflowStatus(rec: Partial<ArchiveRecord>): WorkflowStatus {
  if (rec.workflowStatus) return rec.workflowStatus;
  if (rec.archiveStatus === 'Dimusnahkan') return 'Selesai Diarsipkan';
  if (
    rec.finalFate === 'Musnah' &&
    typeof rec.retentionEndYear === 'number' &&
    rec.retentionEndYear <= CURRENT_ARCHIVE_YEAR
  ) {
    return 'Jadwal Usulan Pemusnahan';
  }
  if (rec.processStatus === 'Diarsipkan') return 'Dalam Masa Retensi';
  if (rec.processStatus === 'Selesai') return 'Menunggu Pengelolaan Arsip';
  if (rec.processStatus === 'Sedang Diproses') return 'Sedang Diproses Pengolah';
  return 'Menunggu Pemeriksaan Pimpinan';
}

export function normalizeArchiveRecord(raw: Partial<ArchiveRecord>): ArchiveRecord {
  const workflowStatus = inferLegacyWorkflowStatus(raw);
  const createdBy: UserRole = raw.createdBy || 'sekretaris1';
  const createdAt = raw.createdAt || new Date().toISOString();
  const letterNumber = raw.letterNumber || '-';
  const id = raw.id || `ars-${Date.now()}`;

  const defaultHistory: ActivityLogEntry[] =
    Array.isArray(raw.activityHistory) && raw.activityHistory.length > 0
      ? raw.activityHistory
      : [
          {
            id: `act-init-${id}`,
            letterId: id,
            letterNumber,
            actorName: ROLE_LABEL_LOOKUP[createdBy] || 'Sekretaris',
            actorRole: createdBy,
            timestamp: createdAt,
            action: 'Registrasi Awal Surat',
            fromStatus: '-',
            toStatus: workflowStatus,
            note: 'Tercatat dalam sistem ArsipHub.',
          },
        ];

  const retentionStartYear = Number(raw.retentionStartYear) || CURRENT_ARCHIVE_YEAR;
  const retentionEndYear = Math.max(
    retentionStartYear,
    Number(raw.retentionEndYear) || retentionStartYear + 5
  );

  const isAlreadyArchived =
    workflowStatus === 'Dalam Pengelolaan Arsip' ||
    workflowStatus === 'Dalam Masa Retensi' ||
    workflowStatus === 'Jadwal Usulan Pemusnahan' ||
    workflowStatus === 'Selesai Diarsipkan';

  const isForwardedOrBeyond =
    isAlreadyArchived ||
    workflowStatus === 'Selesai Diproses' ||
    workflowStatus === 'Menunggu Pengelolaan Arsip';

  const updatedAt = raw.updatedAt || createdAt;
  const classificationCode = raw.classificationCode || '005';

  return {
    id,
    type: raw.type === 'keluar' ? 'keluar' : 'masuk',
    letterNumber,
    subject: raw.subject || '-',
    originOrDestination: raw.originOrDestination || '-',
    letterDate: raw.letterDate || createdAt.slice(0, 10),
    receivedDate: raw.receivedDate || raw.letterDate || createdAt.slice(0, 10),
    classificationCode,
    classificationName: resolveClassificationName(classificationCode, raw.classificationName),
    urgency: raw.urgency || 'Biasa',
    bodyText: raw.bodyText || '',
    attachmentName: raw.attachmentName,
    attachmentDataUrl: raw.attachmentDataUrl,
    workflowStatus,
    revisionNotes: raw.revisionNotes,
    digitalSignature: raw.digitalSignature,
    activityHistory: defaultHistory,
    disposedTo: raw.disposedTo || '',
    dispositionDate: raw.dispositionDate || '',
    dispositionPriority: raw.dispositionPriority || raw.urgency || 'Biasa',
    dispositionDeadline: raw.dispositionDeadline,
    dispositionAcceptedAt: raw.dispositionAcceptedAt,
    forwardedToArchivistAt:
      raw.forwardedToArchivistAt || (isForwardedOrBeyond ? updatedAt : undefined),
    handlerNotes: raw.handlerNotes,
    processStatus: deriveProcessStatusFromWorkflow(workflowStatus),
    dispositionInstruction: raw.dispositionInstruction || '',
    storageLocation:
      raw.storageLocation || (isAlreadyArchived ? 'Rak Arsip Utama' : undefined),
    storageCode: raw.storageCode,
    archivedAt:
      raw.archivedAt || (isAlreadyArchived ? updatedAt.slice(0, 10) : undefined),
    retentionStartYear,
    retentionEndYear,
    proposedDestructionDate:
      raw.proposedDestructionDate ||
      (workflowStatus === 'Jadwal Usulan Pemusnahan'
        ? `${retentionEndYear}-12-31`
        : undefined),
    finalFate: raw.finalFate || 'Musnah',
    archiveStatus: raw.archiveStatus || 'Aktif',
    archivistNotes: raw.archivistNotes || '',
    destroyedAt: raw.destroyedAt,
    destructionMinutesNumber: raw.destructionMinutesNumber,
    createdBy,
    createdAt,
    updatedAt,
  };
}

export const DEFAULT_REPORT_CONFIG: ReportConfig = {
  scope: 'semua',
  dateFrom: '',
  dateTo: '',
  includeReadyToDestroyInDestroyedSection: true,
  institutionName: 'SISTEM KEARSIPAN & TATA PERSURATAN',
  unitName: 'Bagian Tata Persuratan, Disposisi & Pengelolaan Arsip',
  institutionAddress: '',
  city: '',
  reportNumber: 'LAP-ARSIP/XII/2026/001',
  leaderName: '',
  leaderNip: '',
  archivistName: '',
  archivistNip: '',
};

const BASE_ARCHIVE_RECORDS: Partial<ArchiveRecord>[] = [
  {
    id: 'ars-001',
    type: 'masuk',
    letterNumber: '005/SM-DIKNAS/XI/2026',
    subject: 'Undangan Rapat Koordinasi Evaluasi Kearsipan Digital Semester II',
    originOrDestination: 'Dinas Pendidikan dan Kebudayaan Kota',
    letterDate: '2026-11-18',
    receivedDate: '2026-11-19',
    classificationCode: '005.1',
    urgency: 'Segera',
    bodyText:
      'Mengharap kehadiran Kepala Bagian Tata Usaha beserta Arsiparis Ahli Muda untuk mengikuti rapat koordinasi evaluasi implementasi sistem kearsipan digital dan penyelarasan jadwal retensi arsip semester II tahun 2026.',
    attachmentName: 'Undangan_Rakor_Kearsipan_2026.pdf',
    disposedTo: 'Arsiparis (arsiparis1)',
    dispositionDate: '2026-11-19',
    processStatus: 'Sedang Diproses',
    dispositionInstruction:
      'Hadiri rapat koordinasi dan siapkan rekapitulasi arsip aktif, inaktif, serta daftar usul musnah tahun 2026.',
    retentionStartYear: 2026,
    retentionEndYear: 2031,
    finalFate: 'Dinilai Kembali',
    archiveStatus: 'Aktif',
    archivistNotes: 'Berkas undangan telah diregistrasi dan ditautkan ke agenda rapat November.',
    createdBy: 'sekretaris1',
    createdAt: '2026-11-19T08:30:00Z',
    updatedAt: '2026-11-19T10:15:00Z',
  },
  {
    id: 'ars-002',
    type: 'masuk',
    letterNumber: '045/SM-ANRI/XI/2026',
    subject: 'Permohonan Data Inventarisasi Arsip Inaktif & Jadwal Retensi',
    originOrDestination: 'Arsip Nasional Republik Indonesia (ANRI)',
    letterDate: '2026-11-24',
    receivedDate: '2026-11-25',
    classificationCode: '045.2',
    urgency: 'Penting',
    bodyText:
      'Sehubungan dengan audit pengawasan kearsipan eksternal tahun anggaran 2026, diminta kepada instansi untuk mengirimkan daftar inventarisasi arsip inaktif serta berita acara pemusnahan arsip yang telah dilaksanakan.',
    attachmentName: 'Surat_ANRI_Inventarisasi_2026.pdf',
    disposedTo: 'Unit Pengolah (pengolah1)',
    dispositionDate: '2026-11-25',
    processStatus: 'Menunggu Disposisi',
    dispositionInstruction:
      'Mohon arahan pimpinan untuk verifikasi kelengkapan daftar pertelaan arsip sebelum dikirimkan ke ANRI.',
    retentionStartYear: 2026,
    retentionEndYear: 2036,
    finalFate: 'Permanen',
    archiveStatus: 'Aktif',
    archivistNotes: 'Menunggu paraf pimpinan pada lembar pengantar pengiriman data.',
    createdBy: 'sekretaris1',
    createdAt: '2026-11-25T09:10:00Z',
    updatedAt: '2026-11-25T09:10:00Z',
  },
  {
    id: 'ars-003',
    type: 'masuk',
    letterNumber: '800/SM-BKD/X/2026',
    subject: 'Usulan Kenaikan Pangkat Reguler & Penilaian Angka Kredit Arsiparis',
    originOrDestination: 'Badan Kepegawaian Daerah Provinsi',
    letterDate: '2026-10-12',
    receivedDate: '2026-10-13',
    classificationCode: '800.1',
    urgency: 'Penting',
    bodyText:
      'Penyampaian daftar nominatif pegawai fungsional arsiparis dan pengelola surat yang memenuhi syarat pengusulan kenaikan pangkat periode Desember 2026.',
    attachmentName: 'Nominatif_PAK_2026.pdf',
    disposedTo: 'Sekretaris (sekretaris1)',
    dispositionDate: '2026-10-13',
    processStatus: 'Selesai',
    dispositionInstruction:
      'Verifikasi berkas kepegawaian pegawai terkait dan teruskan salinan SK ke bagian SDM.',
    retentionStartYear: 2026,
    retentionEndYear: 2036,
    finalFate: 'Permanen',
    archiveStatus: 'Aktif',
    archivistNotes: 'Seluruh berkas pendukung telah diverifikasi dan diunggah ke sistem kepegawaian.',
    createdBy: 'sekretaris1',
    createdAt: '2026-10-13T08:00:00Z',
    updatedAt: '2026-10-20T14:22:00Z',
  },
  {
    id: 'ars-004',
    type: 'masuk',
    letterNumber: '900/SM-BPKAD/IX/2026',
    subject: 'Permintaan Rekonsiliasi Realisasi Belanja Operasional Persuratan Triwulan III',
    originOrDestination: 'Badan Pengelola Keuangan dan Aset Daerah',
    letterDate: '2026-09-28',
    receivedDate: '2026-09-29',
    classificationCode: '900.4',
    urgency: 'Segera',
    bodyText:
      'Dimohon kepada bendahara pengeluaran pembantu untuk membawa dokumen SPJ belanja alat tulis kantor, perangko, serta pemeliharaan alat pemindai arsip pada jadwal rekonsiliasi Triwulan III.',
    disposedTo: 'Unit Pengolah (pengolah1)',
    dispositionDate: '2026-09-29',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Rekonsiliasi telah dilaksanakan dan berita acara rekonsiliasi disimpan.',
    retentionStartYear: 2026,
    retentionEndYear: 2031,
    finalFate: 'Musnah',
    archiveStatus: 'Inaktif',
    archivistNotes: 'Tindak lanjut selesai, dipindahkan ke boks arsip keuangan 2026.',
    createdBy: 'sekretaris1',
    createdAt: '2026-09-29T07:45:00Z',
    updatedAt: '2026-10-05T11:30:00Z',
  },
  {
    id: 'ars-005',
    type: 'masuk',
    letterNumber: '180/SM-HKM/XII/2026',
    subject: 'Sosialisasi Pedoman Tata Naskah Dinas Elektronik Terbaru',
    originOrDestination: 'Biro Hukum Sekretariat Daerah',
    letterDate: '2026-12-01',
    receivedDate: '2026-12-01',
    classificationCode: '180.2',
    urgency: 'Biasa',
    bodyText:
      'Menyampaikan salinan Peraturan Kepala Daerah mengenai standardisasi penomoran surat elektronik dan penggunaan tanda tangan elektronik tersertifikasi di lingkungan instansi.',
    attachmentName: 'Pedoman_TNDE_2026.pdf',
    disposedTo: 'Pimpinan (pimpinan1)',
    dispositionDate: '2026-12-01',
    processStatus: 'Menunggu Disposisi',
    dispositionInstruction: 'Untuk diketahui pimpinan dan dijadwalkan sosialisasi internal.',
    retentionStartYear: 2026,
    retentionEndYear: 2036,
    finalFate: 'Permanen',
    archiveStatus: 'Aktif',
    archivistNotes: 'Naskah regulasi acuan operasional persuratan.',
    createdBy: 'sekretaris1',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'ars-006',
    type: 'keluar',
    letterNumber: '024/SK-TU/XI/2026',
    subject: 'Surat Pengantar Pengiriman Laporan Bulanan Arsip Digital November 2026',
    originOrDestination: 'Inspektorat Daerah Kota Malang',
    letterDate: '2026-11-30',
    receivedDate: '2026-11-30',
    classificationCode: '045.1',
    urgency: 'Penting',
    bodyText:
      'Bersama ini kami sampaikan laporan rekapitulasi pengelolaan surat masuk, surat keluar, dan pemeliharaan arsip digital periode bulan November 2026 sebagai bahan evaluasi pengawasan internal.',
    attachmentName: 'Pengantar_LapBul_Nov2026.pdf',
    disposedTo: 'Sekretaris (sekretaris1)',
    dispositionDate: '2026-11-30',
    processStatus: 'Selesai',
    dispositionInstruction: 'Telah dikirimkan melalui kurir dinas dan sistem e-Office.',
    retentionStartYear: 2026,
    retentionEndYear: 2031,
    finalFate: 'Musnah',
    archiveStatus: 'Aktif',
    archivistNotes: 'Arsip pertinggal surat keluar disimpan pada ordner SK-2026.',
    createdBy: 'sekretaris1',
    createdAt: '2026-11-30T13:20:00Z',
    updatedAt: '2026-11-30T15:00:00Z',
  },
  {
    id: 'ars-007',
    type: 'keluar',
    letterNumber: '029/SK-TU/XII/2026',
    subject: 'Undangan Bimbingan Teknis Pengelolaan & Penyusutan Arsip Unit Kerja',
    originOrDestination: 'Seluruh Kepala Subbagian & Unit Pengolah',
    letterDate: '2026-12-02',
    receivedDate: '2026-12-02',
    classificationCode: '005.3',
    urgency: 'Segera',
    bodyText:
      'Mengundang seluruh pengelola surat unit kerja untuk mengikuti Bimbingan Teknis penggunaan fitur pelaporan PDF otomatis dan pemilahan arsip habis masa retensi pada tanggal 10 Desember 2026.',
    disposedTo: 'Unit Pengolah (pengolah1)',
    dispositionDate: '2026-12-02',
    processStatus: 'Sedang Diproses',
    dispositionInstruction: 'Konfirmasi kehadiran masing-masing unit kerja paling lambat 7 Desember 2026.',
    retentionStartYear: 2026,
    retentionEndYear: 2029,
    finalFate: 'Musnah',
    archiveStatus: 'Aktif',
    archivistNotes: 'Surat undangan internal yang sedang didistribusikan ke unit pengolah.',
    createdBy: 'sekretaris1',
    createdAt: '2026-12-02T09:40:00Z',
    updatedAt: '2026-12-02T11:15:00Z',
  },
  {
    id: 'ars-008',
    type: 'keluar',
    letterNumber: '019/SK-TU/X/2026',
    subject: 'Berita Acara Serah Terima Perangkat Pemindai Arsip Berkecepatan Tinggi',
    originOrDestination: 'Dinas Komunikasi dan Informatika',
    letterDate: '2026-10-22',
    receivedDate: '2026-10-22',
    classificationCode: '027.2',
    urgency: 'Penting',
    bodyText:
      'Penyerahan dan uji fungsi 2 unit perangkat pemindai dokumen duplex untuk menunjang alih media arsip kertas ke format PDF/A.',
    attachmentName: 'BAST_Scanner_2026.pdf',
    disposedTo: 'Arsiparis (arsiparis1)',
    dispositionDate: '2026-10-22',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Simpan bukti BAST sebagai arsip aset inventaris.',
    retentionStartYear: 2026,
    retentionEndYear: 2036,
    finalFate: 'Permanen',
    archiveStatus: 'Aktif',
    archivistNotes: 'Dokumen aset bernilai guna permanen selama barang inventaris masih tercatat.',
    createdBy: 'sekretaris1',
    createdAt: '2026-10-22T14:00:00Z',
    updatedAt: '2026-10-24T09:00:00Z',
  },
  {
    id: 'ars-009',
    type: 'keluar',
    letterNumber: '031/SK-TU/XII/2026',
    subject: 'Nota Dinas Permintaan Daftar Arsip Usul Musnah Tahun Retensi 2026',
    originOrDestination: 'Tim Penilai Penyusutan Arsip Instansi',
    letterDate: '2026-12-03',
    receivedDate: '2026-12-03',
    classificationCode: '045.4',
    urgency: 'Rahasia',
    bodyText:
      'Menyampaikan instruksi kepada Tim Penilai Arsip untuk melakukan verifikasi fisik atas arsip inaktif periode 2018–2021 yang telah berakhir masa retensinya pada tahun 2026.',
    disposedTo: 'Arsiparis (arsiparis1)',
    dispositionDate: '2026-12-03',
    processStatus: 'Sedang Diproses',
    dispositionInstruction: 'Siapkan lampiran daftar arsip siap dimusnahkan beserta hasil penilaian.',
    retentionStartYear: 2026,
    retentionEndYear: 2036,
    finalFate: 'Permanen',
    archiveStatus: 'Aktif',
    archivistNotes: 'Dasar pelaksanaan pemusnahan arsip tahap II tahun 2026.',
    createdBy: 'pimpinan1',
    createdAt: '2026-12-03T08:15:00Z',
    updatedAt: '2026-12-03T08:15:00Z',
  },
  {
    id: 'ars-010',
    type: 'masuk',
    letterNumber: '005/SM-UM/III/2021',
    subject: 'Undangan Rapat Koordinasi Rutin Pengelolaan ATK Triwulan I 2021',
    originOrDestination: 'Bagian Umum Sekretariat Daerah',
    letterDate: '2021-03-08',
    receivedDate: '2021-03-09',
    classificationCode: '005.2',
    urgency: 'Biasa',
    bodyText: 'Undangan rapat koordinasi rutin kebutuhan alat tulis kantor triwulan I tahun 2021.',
    disposedTo: 'Sekretaris (sekretaris1)',
    dispositionDate: '2021-03-09',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Telah dihadiri dan ditindaklanjuti.',
    retentionStartYear: 2021,
    retentionEndYear: 2025,
    finalFate: 'Musnah',
    archiveStatus: 'Dimusnahkan',
    archivistNotes:
      'Telah melewati masa retensi 4 tahun, tidak memiliki nilai guna berkelanjutan. Dimusnahkan dengan metode pencacahan kertas.',
    destroyedAt: '2026-06-15',
    destructionMinutesNumber: 'BA-MUSNAH/014/VI/2026',
    createdBy: 'arsiparis1',
    createdAt: '2021-03-09T09:00:00Z',
    updatedAt: '2026-06-15T14:30:00Z',
  },
  {
    id: 'ars-011',
    type: 'keluar',
    letterNumber: '042/SK-UM/VII/2020',
    subject: 'Surat Pemberitahuan Pemeliharaan Rutin Gedung & Jaringan Listrik 2020',
    originOrDestination: 'Seluruh Unit Kerja Bagian Pelayanan',
    letterDate: '2020-07-14',
    receivedDate: '2020-07-14',
    classificationCode: '028.1',
    urgency: 'Biasa',
    bodyText: 'Pemberitahuan pemadaman sementara untuk pemeliharaan panel listrik gedung lantai 1–3.',
    disposedTo: 'Unit Pengolah (pengolah1)',
    dispositionDate: '2020-07-14',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Selesai dilaksanakan pada 18 Juli 2020.',
    retentionStartYear: 2020,
    retentionEndYear: 2024,
    finalFate: 'Musnah',
    archiveStatus: 'Dimusnahkan',
    archivistNotes:
      'Masa simpan aktif-inaktif berakhir 2024. Disetujui Panitia Penilai Arsip untuk dimusnahkan pada gelombang I 2026.',
    destroyedAt: '2026-06-15',
    destructionMinutesNumber: 'BA-MUSNAH/014/VI/2026',
    createdBy: 'arsiparis1',
    createdAt: '2020-07-14T08:00:00Z',
    updatedAt: '2026-06-15T14:30:00Z',
  },
  {
    id: 'ars-012',
    type: 'masuk',
    letterNumber: '091/SM-MITRA/IV/2022',
    subject: 'Penawaran Jasa Pengiriman Dokumen & Ekspedisi Surat Kilat 2022',
    originOrDestination: 'PT Pos Nusantara Regional Timur',
    letterDate: '2022-04-04',
    receivedDate: '2022-04-05',
    classificationCode: '027.5',
    urgency: 'Biasa',
    bodyText: 'Surat penawaran kerja sama tarif korporat pengiriman dokumen instansi tahun anggaran 2022.',
    disposedTo: 'Sekretaris (sekretaris1)',
    dispositionDate: '2022-04-05',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Disimpan sebagai referensi pembanding penyedia jasa.',
    retentionStartYear: 2022,
    retentionEndYear: 2026,
    finalFate: 'Musnah',
    archiveStatus: 'Inaktif',
    archivistNotes: 'Sudah jatuh tempo pemusnahan pada akhir tahun 2026 (Siap Dimusnahkan).',
    createdBy: 'arsiparis1',
    createdAt: '2022-04-05T10:10:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'ars-013',
    type: 'masuk',
    letterNumber: '018/SM-KEMENDAGRI/V/2019',
    subject: 'Surat Edaran Penyesuaian Jam Kerja Bulan Ramadan 1440 H',
    originOrDestination: 'Kementerian Dalam Negeri',
    letterDate: '2019-05-02',
    receivedDate: '2019-05-03',
    classificationCode: '800.3',
    urgency: 'Biasa',
    bodyText: 'Pedoman jam kerja ASN selama bulan Ramadan tahun 2019.',
    disposedTo: 'Sekretaris (sekretaris1)',
    dispositionDate: '2019-05-03',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Telah disosialisasikan kepada seluruh pegawai.',
    retentionStartYear: 2019,
    retentionEndYear: 2023,
    finalFate: 'Musnah',
    archiveStatus: 'Dimusnahkan',
    archivistNotes: 'Dimusnahkan sesuai Berita Acara Pemusnahan Arsip Non-Keuangan periode 2019.',
    destroyedAt: '2026-08-20',
    destructionMinutesNumber: 'BA-MUSNAH/021/VIII/2026',
    createdBy: 'arsiparis1',
    createdAt: '2019-05-03T08:00:00Z',
    updatedAt: '2026-08-20T13:00:00Z',
  },
  {
    id: 'ars-014',
    type: 'keluar',
    letterNumber: '011/SK-TU/II/2023',
    subject: 'Surat Permohonan Peminjaman Ruang Aula untuk Sosialisasi Kearsipan',
    originOrDestination: 'Bagian Rumah Tangga Sekretariat',
    letterDate: '2023-02-10',
    receivedDate: '2023-02-10',
    classificationCode: '005.4',
    urgency: 'Biasa',
    bodyText: 'Permohonan penggunaan ruang aula lantai 2 pada tanggal 20 Februari 2023.',
    disposedTo: 'Unit Pengolah (pengolah1)',
    dispositionDate: '2023-02-10',
    processStatus: 'Diarsipkan',
    dispositionInstruction: 'Kegiatan telah terlaksana.',
    retentionStartYear: 2023,
    retentionEndYear: 2026,
    finalFate: 'Musnah',
    archiveStatus: 'Inaktif',
    archivistNotes: 'Retensi berakhir tahun 2026, masuk daftar usul musnah tahap II.',
    createdBy: 'sekretaris1',
    createdAt: '2023-02-10T09:00:00Z',
    updatedAt: '2026-02-01T10:00:00Z',
  },
  {
    id: 'ars-015',
    type: 'masuk',
    letterNumber: '077/SM-DISPUSIP/VIII/2024',
    subject: 'Berita Acara Verifikasi Arsip Rusak Akibat Kelembaban Ruang Penyimpanan',
    originOrDestination: 'Unit Depot Arsip Regional',
    letterDate: '2024-08-19',
    receivedDate: '2024-08-20',
    classificationCode: '045.6',
    urgency: 'Penting',
    bodyText:
      'Laporan kondisi fisik beberapa berkas arsip tahun 2020–2023 yang mengalami pelapukan tepi kertas dan memerlukan restorasi serta alih media digital.',
    disposedTo: 'Arsiparis (arsiparis1)',
    dispositionDate: '2024-08-20',
    processStatus: 'Sedang Diproses',
    dispositionInstruction: 'Lakukan laminasi tisu Jepang dan pemindaian ulang resolusi 300 DPI.',
    retentionStartYear: 2024,
    retentionEndYear: 2034,
    finalFate: 'Dinilai Kembali',
    archiveStatus: 'Diperbaiki',
    archivistNotes: 'Sedang dalam proses restorasi fisik dan digitalisasi ulang di ruang preservasi.',
    createdBy: 'arsiparis1',
    createdAt: '2024-08-20T10:30:00Z',
    updatedAt: '2026-11-10T11:45:00Z',
  },
];

const EXTRA_INSTANCES = [
  'Dinas Pendidikan dan Kebudayaan Kota',
  'Badan Kepegawaian Daerah Provinsi',
  'Inspektorat Daerah Kota Malang',
  'Dinas Komunikasi dan Informatika',
  'Badan Pengelola Keuangan dan Aset Daerah',
  'Arsip Nasional Republik Indonesia (ANRI)',
  'Biro Organisasi Sekretariat Daerah',
  'Dinas Kependudukan dan Pencatatan Sipil',
  'Bappeda Kota Malang',
  'Bagian Hukum & Tata Laksana',
  'Unit Pelaksana Teknis Layanan Arsip',
  'Kementerian Pendayagunaan Aparatur Negara',
  'Dinas Perpustakaan dan Kearsipan Provinsi',
  'Bagian Umum & Perlengkapan Sekretariat',
];

const EXTRA_SUBJECTS_MASUK = [
  'Undangan Rapat Evaluasi Kinerja Tata Persuratan',
  'Permohonan Verifikasi Daftar Arsip Inaktif Tahunan',
  'Penyampaian Laporan Realisasi Anggaran Operasional',
  'Surat Edaran Penyelarasan Kode Klasifikasi Arsip',
  'Permintaan Data Pegawai Fungsional Arsiparis',
  'Pemberitahuan Jadwal Audit Kearsipan Internal',
  'Usulan Pemusnahan Arsip Habis Masa Retensi',
  'Permohonan Peminjaman Berkas Arsip Vital Instansi',
  'Konfirmasi Kehadiran Bimbingan Teknis TNDE',
  'Laporan Pemeliharaan Perangkat Pemindai Dokumen',
  'Tanggapan Atas Nota Dinas Penataan Depot Arsip',
  'Pengantar Pengiriman Berkas Serah Terima Jabatan',
];

const EXTRA_SUBJECTS_KELUAR = [
  'Pengantar Pengiriman Rekapitulasi Arsip Triwulanan',
  'Undangan Sosialisasi Sistem ArsipHub Terpadu',
  'Nota Dinas Penertiban Penomoran Naskah Dinas',
  'Surat Tugas Tim Penilai Penyusutan Arsip Instansi',
  'Balasan Permohonan Data Inventarisasi Surat Masuk',
  'Berita Acara Penyerahan Arsip Statis ke Lembaga Kearsipan',
  'Surat Pemberitahuan Jadwal Alih Media Dokumen Fisik',
  'Edaran Standar Penyimpanan Boks & Ordner Arsip',
  'Permohonan Persetujuan Pemusnahan Arsip Non-Keuangan',
  'Laporan Pelaksanaan Digitalisasi Surat Periode Berjalan',
];

const EXTRA_CLASSIFICATIONS = [
  { code: '005.1', prefix: 'UM' },
  { code: '045.2', prefix: 'ARS' },
  { code: '421.3', prefix: 'DIK' },
  { code: '800.1', prefix: 'SDM' },
  { code: '900.2', prefix: 'KEU' },
  { code: '027.4', prefix: 'PLG' },
  { code: '180.1', prefix: 'HKM' },
];

const EXTRA_INSTRUCTIONS = [
  'Tindak lanjuti sesuai ketentuan tata naskah dinas.',
  'Koordinasikan dengan unit pengolah terkait dan laporkan hasilnya.',
  'Pelajari dan siapkan bahan tanggapan sebelum batas waktu.',
  'Arsipkan sebagai dokumen rujukan operasional instansi.',
  'Verifikasi kelengkapan lampiran sebelum diteruskan ke pimpinan.',
  'Jadwalkan dalam agenda rapat evaluasi bulan berjalan.',
];

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function generateAdditionalRecords(count: number, startIndex: number): Partial<ArchiveRecord>[] {
  const generated: Partial<ArchiveRecord>[] = [];
  const urgencies: ArchiveRecord['urgency'][] = ['Biasa', 'Penting', 'Segera', 'Rahasia'];
  const processStatuses: ArchiveRecord['processStatus'][] = [
    'Menunggu Disposisi',
    'Sedang Diproses',
    'Selesai',
    'Diarsipkan',
  ];
  const roles: ArchiveRecord['createdBy'][] = [
    'sekretaris1',
    'pimpinan1',
    'pengolah1',
    'arsiparis1',
  ];

  for (let i = 0; i < count; i += 1) {
    const seq = startIndex + i; // 16 .. 250
    const isIncoming = i % 10 < 6; // ~60% Surat Masuk, ~40% Surat Keluar
    const type: ArchiveRecord['type'] = isIncoming ? 'masuk' : 'keluar';

    const classItem = EXTRA_CLASSIFICATIONS[i % EXTRA_CLASSIFICATIONS.length];
    const originOrDestination = EXTRA_INSTANCES[(i * 3 + 1) % EXTRA_INSTANCES.length];
    const subjectPool = isIncoming ? EXTRA_SUBJECTS_MASUK : EXTRA_SUBJECTS_KELUAR;
    const baseSubject = subjectPool[i % subjectPool.length];

    // Spread dates realistically: some older (2019-2023) for retention/destruction, majority in 2025-2026
    let year = 2026;
    if (i % 7 === 0) year = 2020 + (i % 3); // 2020, 2021, 2022
    else if (i % 5 === 0) year = 2024 + (i % 2); // 2024, 2025
    const month = (i % 12) + 1;
    const day = ((i * 7) % 27) + 1;
    const letterDate = `${year}-${pad2(month)}-${pad2(day)}`;
    const receivedDay = Math.min(28, day + (isIncoming ? 1 : 0));
    const receivedDate = `${year}-${pad2(month)}-${pad2(receivedDay)}`;

    const letterNumber = `${pad3(seq)}/${isIncoming ? 'SM' : 'SK'}-${classItem.prefix}/${
      ROMAN_MONTHS[month - 1]
    }/${year}`;

    const urgency = urgencies[(i * 5 + 2) % urgencies.length];
    const disposedTo = DISPOSITION_TARGETS[i % DISPOSITION_TARGETS.length];

    // Archive status & retention logic
    let retentionStartYear = year;
    let retentionEndYear = year + (i % 4 === 0 ? 3 : 5);
    let finalFate: ArchiveRecord['finalFate'] =
      i % 6 === 0 ? 'Permanen' : i % 5 === 0 ? 'Dinilai Kembali' : 'Musnah';
    let archiveStatus: ArchiveRecord['archiveStatus'] = 'Aktif';
    let processStatus: ArchiveRecord['processStatus'] =
      processStatuses[i % processStatuses.length];
    let destroyedAt: string | undefined;
    let destructionMinutesNumber: string | undefined;
    let archivistNotes = `Berkas ke-${seq} tercatat rapi dalam indeks klasifikasi ${classItem.code}.`;

    if (year <= 2022) {
      retentionEndYear = Math.min(2026, year + 4);
      finalFate = 'Musnah';
      processStatus = 'Diarsipkan';
      if (i % 2 === 0) {
        archiveStatus = 'Dimusnahkan';
        const destMonth = ((i % 10) + 1);
        destroyedAt = `2026-${pad2(destMonth)}-${pad2(((i * 3) % 25) + 1)}`;
        destructionMinutesNumber = `BA-MUSNAH/${pad3(seq)}/${ROMAN_MONTHS[destMonth - 1]}/2026`;
        archivistNotes =
          'Telah melewati masa retensi dan disetujui panitia penilai untuk dimusnahkan.';
      } else {
        archiveStatus = 'Inaktif';
        archivistNotes = 'Jatuh tempo pemusnahan pada tahun 2026 (Siap Dimusnahkan).';
      }
    } else if (i % 19 === 0) {
      archiveStatus = 'Diperbaiki';
      archivistNotes = 'Dalam proses alih media ulang dan perbaikan fisik berkas.';
    } else if (year <= 2024) {
      archiveStatus = 'Inaktif';
    }

    const subject = `${baseSubject} — ${originOrDestination.split(' ')[0]} #${pad3(seq)}`;

    generated.push({
      id: `ars-${pad3(seq)}`,
      type,
      letterNumber,
      subject,
      originOrDestination,
      letterDate,
      receivedDate,
      classificationCode: classItem.code,
      urgency,
      bodyText: `${baseSubject} terkait koordinasi administrasi dan pengelolaan dokumen kearsipan nomor ${letterNumber} bersama ${originOrDestination}.`,
      attachmentName:
        i % 3 === 0 ? `Lampiran_${isIncoming ? 'SM' : 'SK'}_${pad3(seq)}.pdf` : undefined,
      disposedTo,
      dispositionDate: receivedDate,
      processStatus,
      dispositionInstruction: EXTRA_INSTRUCTIONS[i % EXTRA_INSTRUCTIONS.length],
      retentionStartYear,
      retentionEndYear,
      finalFate,
      archiveStatus,
      archivistNotes,
      destroyedAt,
      destructionMinutesNumber,
      createdBy: roles[i % roles.length],
      createdAt: `${receivedDate}T08:${pad2((i * 7) % 59)}:00Z`,
      updatedAt: `${receivedDate}T14:${pad2((i * 11) % 59)}:00Z`,
    });
  }

  return generated;
}

export const INITIAL_ARCHIVE_RECORDS: ArchiveRecord[] = [
  ...BASE_ARCHIVE_RECORDS,
  ...generateAdditionalRecords(250 - BASE_ARCHIVE_RECORDS.length, BASE_ARCHIVE_RECORDS.length + 1),
].map((rec) => normalizeArchiveRecord(rec));

