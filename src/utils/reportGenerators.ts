import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { isReadyForDestruction } from '../data/seedArchives';
import { ArchiveRecord, ReportConfig, ReportScope } from '../types/archive';

export interface ReportSummaryMetrics {
  totalRecords: number;
  totalMasuk: number;
  totalKeluar: number;
  totalDisposisi: number;
  menungguDisposisi: number;
  sedangDiproses: number;
  selesai: number;
  diarsipkan: number;
  arsipAktif: number;
  arsipInaktif: number;
  arsipDiperbaiki: number;
  siapDimusnahkan: number;
  telahDimusnahkan: number;
}

export interface ReportDataset {
  filteredAll: ArchiveRecord[];
  suratMasuk: ArchiveRecord[];
  suratKeluar: ArchiveRecord[];
  disposisi: ArchiveRecord[];
  dimusnahkan: ArchiveRecord[];
  siapMusnah: ArchiveRecord[];
  penyusutanGabungan: ArchiveRecord[];
  summary: ReportSummaryMetrics;
}

const SCOPE_LABELS: Record<ReportScope, string> = {
  semua: 'Laporan Lengkap (Surat Masuk, Keluar, Disposisi & Dimusnahkan)',
  masuk: 'Rekapitulasi Surat Masuk',
  keluar: 'Rekapitulasi Surat Keluar',
  disposisi: 'Rekapitulasi Disposisi & Tindak Lanjut',
  dimusnahkan: 'Berita Acara & Daftar Arsip Dimusnahkan',
};

export function getScopeLabel(scope: ReportScope): string {
  return SCOPE_LABELS[scope];
}

export function formatIndonesianDate(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatLongIndonesianDate(isoDate?: string): string {
  const target = isoDate ? new Date(`${isoDate.slice(0, 10)}T00:00:00`) : new Date();
  if (Number.isNaN(target.getTime())) return isoDate || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(target);
}

function matchesDateWindow(record: ArchiveRecord, dateFrom: string, dateTo: string): boolean {
  if (!dateFrom && !dateTo) return true;

  const checkDate = (candidate?: string): boolean => {
    if (!candidate) return false;
    const d = candidate.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  if (checkDate(record.letterDate)) return true;
  if (record.archiveStatus === 'Dimusnahkan' && checkDate(record.destroyedAt)) {
    return true;
  }
  return false;
}

function matchesDocumentSearch(record: ArchiveRecord, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystacks = [
    record.letterNumber,
    record.subject,
    record.originOrDestination,
    record.classificationCode,
    record.urgency,
    record.disposedTo,
    record.dispositionInstruction,
    record.processStatus,
    record.archiveStatus,
    record.archivistNotes,
    record.destructionMinutesNumber || '',
    record.bodyText,
  ];
  return haystacks.some((item) => item.toLowerCase().includes(q));
}

export function buildReportDataset(
  records: ArchiveRecord[],
  config: ReportConfig,
  searchQuery = ''
): ReportDataset {
  const filteredAll = records
    .filter(
      (r) =>
        matchesDateWindow(r, config.dateFrom, config.dateTo) &&
        matchesDocumentSearch(r, searchQuery)
    )
    .sort((a, b) => b.letterDate.localeCompare(a.letterDate));

  const suratMasuk = filteredAll.filter((r) => r.type === 'masuk');
  const suratKeluar = filteredAll.filter((r) => r.type === 'keluar');

  const disposisi = filteredAll.filter(
    (r) =>
      Boolean(r.disposedTo?.trim()) ||
      Boolean(r.dispositionInstruction?.trim()) ||
      r.processStatus !== 'Diarsipkan'
  );

  const dimusnahkan = filteredAll.filter((r) => r.archiveStatus === 'Dimusnahkan');
  const siapMusnah = filteredAll.filter((r) => isReadyForDestruction(r));

  const penyusutanGabungan = config.includeReadyToDestroyInDestroyedSection
    ? [...dimusnahkan, ...siapMusnah]
    : [...dimusnahkan];

  const summary: ReportSummaryMetrics = {
    totalRecords: filteredAll.length,
    totalMasuk: suratMasuk.length,
    totalKeluar: suratKeluar.length,
    totalDisposisi: disposisi.length,
    menungguDisposisi: disposisi.filter((r) => r.processStatus === 'Menunggu Disposisi').length,
    sedangDiproses: disposisi.filter((r) => r.processStatus === 'Sedang Diproses').length,
    selesai: disposisi.filter((r) => r.processStatus === 'Selesai').length,
    diarsipkan: disposisi.filter((r) => r.processStatus === 'Diarsipkan').length,
    arsipAktif: filteredAll.filter((r) => r.archiveStatus === 'Aktif').length,
    arsipInaktif: filteredAll.filter((r) => r.archiveStatus === 'Inaktif').length,
    arsipDiperbaiki: filteredAll.filter((r) => r.archiveStatus === 'Diperbaiki').length,
    siapDimusnahkan: siapMusnah.length,
    telahDimusnahkan: dimusnahkan.length,
  };

  return {
    filteredAll,
    suratMasuk,
    suratKeluar,
    disposisi,
    dimusnahkan,
    siapMusnah,
    penyusutanGabungan,
    summary,
  };
}

function getPeriodLabel(config: ReportConfig): string {
  if (!config.dateFrom && !config.dateTo) {
    return 'Seluruh Periode Tercatat';
  }
  const from = config.dateFrom ? formatIndonesianDate(config.dateFrom) : 'Awal';
  const to = config.dateTo ? formatIndonesianDate(config.dateTo) : 'Sekarang';
  return `${from} s.d. ${to}`;
}

type DocWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

function drawSectionHeading(doc: DocWithAutoTable, title: string, subtitle: string, y: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  let nextY = y;
  if (nextY > pageHeight - 42) {
    doc.addPage();
    nextY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, nextY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, 14, nextY + 4.2);
  return nextY + 7;
}

export function generateAutomaticPdfReport(
  records: ArchiveRecord[],
  config: ReportConfig,
  searchQuery = ''
): { filename: string; dataset: ReportDataset } {
  const dataset = buildReportDataset(records, config, searchQuery);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const todayIso = new Date().toISOString().slice(0, 10);

  // Kop Surat Resmi
  const hasAddress = Boolean(config.institutionAddress.trim());
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    (config.institutionName.trim() || 'SISTEM KEARSIPAN & TATA PERSURATAN').toUpperCase(),
    pageWidth / 2,
    15,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 58, 138);
  doc.text(
    config.unitName.trim() || 'Bagian Tata Persuratan, Disposisi & Pengelolaan Arsip',
    pageWidth / 2,
    20,
    { align: 'center' }
  );

  if (hasAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(config.institutionAddress.trim(), pageWidth / 2, 24.5, { align: 'center' });
  }

  const lineY = hasAddress ? 27.5 : 24;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.25);
  doc.line(marginX, lineY + 1.1, pageWidth - marginX, lineY + 1.1);

  // Report Header
  const titleY = lineY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN REKAPITULASI KEARSIPAN & PERSURATAN', pageWidth / 2, titleY, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(getScopeLabel(config.scope), pageWidth / 2, titleY + 4.7, { align: 'center' });

  const trimmedQuery = searchQuery.trim();
  const metaRows: string[][] = [
    [
      'Nomor Laporan',
      `: ${config.reportNumber || '-'}`,
      'Tanggal Cetak',
      `: ${formatLongIndonesianDate(todayIso)}`,
    ],
    [
      'Periode Data',
      `: ${getPeriodLabel(config)}`,
      'Total Dokumen',
      `: ${dataset.summary.totalRecords} arsip tercatat`,
    ],
  ];
  if (trimmedQuery) {
    metaRows.push(['Kata Kunci Cari', `: "${trimmedQuery}"`, '', '']);
  }

  // Metadata Box
  autoTable(doc, {
    startY: titleY + 8.5,
    margin: { left: marginX, right: marginX },
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 1.5, bottom: 1.5, left: 2, right: 2 },
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', textColor: [71, 85, 105] },
      1: { cellWidth: 58 },
      2: { cellWidth: 30, fontStyle: 'bold', textColor: [71, 85, 105] },
      3: { cellWidth: 62 },
    },
    body: metaRows,
    didDrawCell: (data) => {
      if (data.row.index === metaRows.length - 1) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height
        );
      }
    },
  });

  let currentY = (doc.lastAutoTable?.finalY ?? 56) + 5;

  // Ringkasan Statistik Eksekutif
  autoTable(doc, {
    startY: currentY,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 8.5,
      halign: 'center',
      textColor: [15, 23, 42],
      cellPadding: 2.5,
    },
    head: [
      [
        'Surat Masuk',
        'Surat Keluar',
        'Dalam Disposisi',
        'Selesai / Diarsipkan',
        'Siap Dimusnahkan',
        'Telah Dimusnahkan',
      ],
    ],
    body: [
      [
        `${dataset.summary.totalMasuk} berkas`,
        `${dataset.summary.totalKeluar} berkas`,
        `${dataset.summary.menungguDisposisi + dataset.summary.sedangDiproses} berkas`,
        `${dataset.summary.selesai + dataset.summary.diarsipkan} berkas`,
        `${dataset.summary.siapDimusnahkan} berkas`,
        `${dataset.summary.telahDimusnahkan} berkas`,
      ],
    ],
  });

  currentY = (doc.lastAutoTable?.finalY ?? currentY + 18) + 8;

  // Section 1: Surat Masuk
  if (config.scope === 'semua' || config.scope === 'masuk') {
    currentY = drawSectionHeading(
      doc,
      'A. REKAPITULASI SURAT MASUK',
      `Menampilkan ${dataset.suratMasuk.length} dokumen surat masuk pada periode laporan.`,
      currentY
    );

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginX, right: marginX },
      theme: 'striped',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7.3,
        textColor: [30, 41, 59],
        cellPadding: 2,
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 34 },
        2: { cellWidth: 22 },
        3: { cellWidth: 34 },
        4: { cellWidth: 46 },
        5: { cellWidth: 18, halign: 'center' },
        6: { cellWidth: 20 },
      },
      head: [['No', 'Nomor Surat', 'Tgl. Surat', 'Pengirim / Asal', 'Perihal', 'Sifat', 'Status']],
      body:
        dataset.suratMasuk.length > 0
          ? dataset.suratMasuk.map((r, i) => [
              i + 1,
              `${r.letterNumber}\nKode: ${r.classificationCode}`,
              `${formatIndonesianDate(r.letterDate)}\nTrm: ${formatIndonesianDate(r.receivedDate)}`,
              r.originOrDestination,
              r.subject,
              r.urgency,
              `${r.processStatus}\n(${r.archiveStatus})`,
            ])
          : [['-', 'Tidak ada data surat masuk pada periode ini', '-', '-', '-', '-', '-']],
    });

    currentY = (doc.lastAutoTable?.finalY ?? currentY + 16) + 8;
  }

  // Section 2: Surat Keluar
  if (config.scope === 'semua' || config.scope === 'keluar') {
    currentY = drawSectionHeading(
      doc,
      'B. REKAPITULASI SURAT KELUAR',
      `Menampilkan ${dataset.suratKeluar.length} dokumen surat keluar pada periode laporan.`,
      currentY
    );

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginX, right: marginX },
      theme: 'striped',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7.3,
        textColor: [30, 41, 59],
        cellPadding: 2,
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 34 },
        2: { cellWidth: 22 },
        3: { cellWidth: 34 },
        4: { cellWidth: 46 },
        5: { cellWidth: 18, halign: 'center' },
        6: { cellWidth: 20 },
      },
      head: [['No', 'Nomor Surat', 'Tgl. Surat', 'Instansi Tujuan', 'Perihal', 'Sifat', 'Status']],
      body:
        dataset.suratKeluar.length > 0
          ? dataset.suratKeluar.map((r, i) => [
              i + 1,
              `${r.letterNumber}\nKode: ${r.classificationCode}`,
              formatIndonesianDate(r.letterDate),
              r.originOrDestination,
              r.subject,
              r.urgency,
              `${r.processStatus}\n(${r.archiveStatus})`,
            ])
          : [['-', 'Tidak ada data surat keluar pada periode ini', '-', '-', '-', '-', '-']],
    });

    currentY = (doc.lastAutoTable?.finalY ?? currentY + 16) + 8;
  }

  // Section 3: Disposisi & Tindak Lanjut
  if (config.scope === 'semua' || config.scope === 'disposisi') {
    currentY = drawSectionHeading(
      doc,
      'C. REKAPITULASI DISPOSISI & TINDAK LANJUT',
      `Menampilkan ${dataset.disposisi.length} berkas dalam alur disposisi dan tindak lanjut unit kerja.`,
      currentY
    );

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginX, right: marginX },
      theme: 'striped',
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7.3,
        textColor: [30, 41, 59],
        cellPadding: 2,
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 34 },
        2: { cellWidth: 42 },
        3: { cellWidth: 30 },
        4: { cellWidth: 44 },
        5: { cellWidth: 24 },
      },
      head: [
        [
          'No',
          'Nomor & Jenis',
          'Perihal Surat',
          'Diteruskan Kepada',
          'Instruksi Disposisi',
          'Status Proses',
        ],
      ],
      body:
        dataset.disposisi.length > 0
          ? dataset.disposisi.map((r, i) => [
              i + 1,
              `${r.letterNumber}\n(${r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'})`,
              r.subject,
              `${r.disposedTo || 'Belum ditentukan'}\nTgl: ${formatIndonesianDate(r.dispositionDate || r.letterDate)}`,
              r.dispositionInstruction || '-',
              r.processStatus,
            ])
          : [['-', 'Tidak ada data disposisi pada periode ini', '-', '-', '-', '-']],
    });

    currentY = (doc.lastAutoTable?.finalY ?? currentY + 16) + 8;
  }

  // Section 4: Arsip Dimusnahkan & Penyusutan
  if (config.scope === 'semua' || config.scope === 'dimusnahkan') {
    currentY = drawSectionHeading(
      doc,
      'D. DAFTAR ARSIP DIMUSNAHKAN & PENYUSUTAN RETENSI',
      `Menampilkan ${dataset.dimusnahkan.length} arsip telah dimusnahkan dan ${dataset.siapMusnah.length} arsip siap dimusnahkan.`,
      currentY
    );

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginX, right: marginX },
      theme: 'striped',
      headStyles: {
        fillColor: [153, 27, 27],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7.3,
        textColor: [30, 41, 59],
        cellPadding: 2,
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 32 },
        2: { cellWidth: 44 },
        3: { cellWidth: 22, halign: 'center' },
        4: { cellWidth: 34 },
        5: { cellWidth: 42 },
      },
      head: [
        [
          'No',
          'Nomor & Jenis',
          'Perihal Arsip',
          'Retensi',
          'Status & Berita Acara',
          'Catatan Pemusnahan',
        ],
      ],
      body:
        dataset.penyusutanGabungan.length > 0
          ? dataset.penyusutanGabungan.map((r, i) => {
              const isDestroyed = r.archiveStatus === 'Dimusnahkan';
              const statusLabel = isDestroyed
                ? `Dimusnahkan\n${r.destructionMinutesNumber || '-'}\nTgl: ${formatIndonesianDate(r.destroyedAt)}`
                : `Siap Dimusnahkan\nNasib: ${r.finalFate}`;
              return [
                i + 1,
                `${r.letterNumber}\n(${r.type === 'masuk' ? 'Masuk' : 'Keluar'})`,
                r.subject,
                `${r.retentionStartYear}–${r.retentionEndYear}\n(${r.retentionEndYear - r.retentionStartYear} thn)`,
                statusLabel,
                r.archivistNotes || '-',
              ];
            })
          : [['-', 'Tidak ada arsip dimusnahkan / siap musnah pada periode ini', '-', '-', '-', '-']],
    });

    currentY = (doc.lastAutoTable?.finalY ?? currentY + 16) + 10;
  }

  // Signature Block (Blank lines by default when signatory info is empty)
  if (currentY > pageHeight - 48) {
    doc.addPage();
    currentY = 22;
  }

  const leftSignX = marginX + 10;
  const rightSignX = pageWidth - marginX - 64;
  const cityPrefix = config.city.trim() ? `${config.city.trim()}, ` : '........................, ';
  const leaderNameText = config.leaderName.trim();
  const leaderNipText = config.leaderNip.trim();
  const archivistNameText = config.archivistName.trim();
  const archivistNipText = config.archivistNip.trim();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', leftSignX, currentY);
  doc.text('Pimpinan / Penanggung Jawab', leftSignX, currentY + 4.5);

  doc.text(`${cityPrefix}${formatLongIndonesianDate(todayIso)}`, rightSignX, currentY);
  doc.text('Pengelola Arsip / Penyusun', rightSignX, currentY + 4.5);

  if (leaderNameText) {
    doc.setFont('helvetica', 'bold');
    doc.text(leaderNameText, leftSignX, currentY + 24);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.text('( ........................................ )', leftSignX, currentY + 24);
  }

  if (archivistNameText) {
    doc.setFont('helvetica', 'bold');
    doc.text(archivistNameText, rightSignX, currentY + 24);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.text('( ........................................ )', rightSignX, currentY + 24);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  if (leaderNipText) {
    doc.text(`NIP. ${leaderNipText}`, leftSignX, currentY + 28.5);
  }
  if (archivistNipText) {
    doc.text(`NIP. ${archivistNipText}`, rightSignX, currentY + 28.5);
  }

  // Page footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12, marginX + contentWidth, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `ArsipHub · Laporan Otomatis (${config.reportNumber || '-'})`,
      marginX,
      pageHeight - 7.5
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, {
      align: 'right',
    });
  }

  const filename = `Laporan_ArsipHub_${config.scope}_${todayIso}.pdf`;
  doc.save(filename);
  return { filename, dataset };
}

export function generateSingleLetterPdf(
  record: ArchiveRecord,
  config: ReportConfig
): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const hasAddress = Boolean(config.institutionAddress.trim());

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    (config.institutionName.trim() || 'SISTEM KEARSIPAN & TATA PERSURATAN').toUpperCase(),
    pageWidth / 2,
    16,
    { align: 'center' }
  );
  doc.setFontSize(9.5);
  doc.setTextColor(30, 58, 138);
  doc.text(
    config.unitName.trim() || 'Bagian Tata Persuratan, Disposisi & Pengelolaan Arsip',
    pageWidth / 2,
    21,
    { align: 'center' }
  );
  if (hasAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(config.institutionAddress.trim(), pageWidth / 2, 25.5, { align: 'center' });
  }

  const singleLineY = hasAddress ? 29 : 25.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(marginX, singleLineY, pageWidth - marginX, singleLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(
    record.type === 'masuk'
      ? 'LEMBAR DISPOSISI & KENDALI SURAT MASUK'
      : 'LEMBAR KENDALI & ARSIP SURAT KELUAR',
    pageWidth / 2,
    37,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 43,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 132 },
    },
    body: [
      ['Nomor Surat', record.letterNumber],
      ['Jenis & Sifat Surat', `${record.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'} · ${record.urgency}`],
      ['Kode Klasifikasi', record.classificationCode],
      [
        record.type === 'masuk' ? 'Instansi Pengirim' : 'Instansi Tujuan',
        record.originOrDestination,
      ],
      ['Tanggal Surat', formatLongIndonesianDate(record.letterDate)],
      [
        record.type === 'masuk' ? 'Tanggal Diterima' : 'Tanggal Pengiriman',
        formatLongIndonesianDate(record.receivedDate || record.letterDate),
      ],
      ['Perihal', record.subject],
      ['Ringkasan / Isi Naskah', record.bodyText || '-'],
      ['Diteruskan Kepada', record.disposedTo || '-'],
      ['Status Pemrosesan', record.processStatus],
      ['Instruksi Disposisi', record.dispositionInstruction || '-'],
      [
        'Jadwal Retensi Arsip',
        `${record.retentionStartYear} s.d. ${record.retentionEndYear} (${record.retentionEndYear - record.retentionStartYear} tahun) · Nasib Akhir: ${record.finalFate}`,
      ],
      ['Status Arsip', record.archiveStatus],
      [
        'Berita Acara Pemusnahan',
        record.archiveStatus === 'Dimusnahkan'
          ? `${record.destructionMinutesNumber || '-'} (${formatLongIndonesianDate(record.destroyedAt)})`
          : 'Belum dimusnahkan',
      ],
      ['Catatan Arsiparis', record.archivistNotes || '-'],
    ],
  });

  const safeNumber = record.letterNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Kendali_Surat_${safeNumber}.pdf`;
  doc.save(filename);
  return filename;
}

function autoFitColumns(rows: Record<string, string | number>[]): XLSX.ColInfo[] {
  if (rows.length === 0) return [{ wch: 24 }];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    for (const row of rows) {
      const val = row[key];
      const str = val === undefined || val === null ? '' : String(val);
      if (str.length > maxLen) maxLen = str.length;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });
}

function appendSheetFromRecords(
  wb: XLSX.WorkBook,
  sheetName: string,
  rows: Record<string, string | number>[]
): void {
  const safeRows =
    rows.length > 0 ? rows : [{ Keterangan: 'Tidak ada data pada kategori dan periode ini' }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  ws['!cols'] = autoFitColumns(safeRows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

export function exportArchiveToExcel(
  records: ArchiveRecord[],
  config: ReportConfig,
  searchQuery = ''
): { filename: string; dataset: ReportDataset } {
  const dataset = buildReportDataset(records, config, searchQuery);
  const wb = XLSX.utils.book_new();
  const todayIso = new Date().toISOString().slice(0, 10);

  // Sheet 1: Ringkasan
  const summaryRows: Record<string, string | number>[] = [
    {
      Indikator: 'Instansi',
      Nilai: config.institutionName || 'Umum',
      Keterangan: config.unitName || '-',
    },
    {
      Indikator: 'Nomor Laporan',
      Nilai: config.reportNumber || '-',
      Keterangan: `Cakupan: ${getScopeLabel(config.scope)}`,
    },
    {
      Indikator: 'Periode Data',
      Nilai: getPeriodLabel(config),
      Keterangan: `Dicetak ${formatLongIndonesianDate(todayIso)}`,
    },
    ...(searchQuery.trim()
      ? [
          {
            Indikator: 'Kata Kunci Pencarian',
            Nilai: searchQuery.trim(),
            Keterangan: 'Filter dokumen aktif',
          },
        ]
      : []),
    { Indikator: 'Total Seluruh Arsip Tercatat', Nilai: dataset.summary.totalRecords, Keterangan: 'Dokumen' },
    { Indikator: 'Total Surat Masuk', Nilai: dataset.summary.totalMasuk, Keterangan: 'Surat Masuk' },
    { Indikator: 'Total Surat Keluar', Nilai: dataset.summary.totalKeluar, Keterangan: 'Surat Keluar' },
    { Indikator: 'Total Berkas dalam Disposisi', Nilai: dataset.summary.totalDisposisi, Keterangan: 'Menunggu / Diproses / Selesai' },
    { Indikator: '  - Menunggu Disposisi', Nilai: dataset.summary.menungguDisposisi, Keterangan: 'Perlu arahan pimpinan' },
    { Indikator: '  - Sedang Diproses', Nilai: dataset.summary.sedangDiproses, Keterangan: 'Ditindaklanjuti unit pengolah' },
    { Indikator: '  - Selesai Ditindaklanjuti', Nilai: dataset.summary.selesai, Keterangan: 'Siap diarsipkan' },
    { Indikator: 'Arsip Aktif', Nilai: dataset.summary.arsipAktif, Keterangan: 'Masa simpan aktif' },
    { Indikator: 'Arsip Inaktif', Nilai: dataset.summary.arsipInaktif, Keterangan: 'Masa simpan inaktif' },
    { Indikator: 'Arsip Dalam Perbaikan', Nilai: dataset.summary.arsipDiperbaiki, Keterangan: 'Restorasi / alih media' },
    { Indikator: 'Arsip Siap Dimusnahkan', Nilai: dataset.summary.siapDimusnahkan, Keterangan: 'Retensi berakhir & nasib Musnah' },
    { Indikator: 'Arsip Telah Dimusnahkan', Nilai: dataset.summary.telahDimusnahkan, Keterangan: 'Memiliki Berita Acara Pemusnahan' },
  ];
  appendSheetFromRecords(wb, 'Ringkasan', summaryRows);

  // Sheet 2: Surat Masuk
  if (config.scope === 'semua' || config.scope === 'masuk') {
    const masukRows = dataset.suratMasuk.map((r, idx) => ({
      No: idx + 1,
      'Nomor Surat': r.letterNumber,
      'Tanggal Surat': r.letterDate,
      'Tanggal Diterima': r.receivedDate || r.letterDate,
      'Pengirim / Instansi Asal': r.originOrDestination,
      'Perihal Surat': r.subject,
      'Kode Klasifikasi': r.classificationCode,
      'Sifat Surat': r.urgency,
      'Diteruskan Kepada': r.disposedTo || '-',
      'Status Proses': r.processStatus,
      'Instruksi Disposisi': r.dispositionInstruction || '-',
      'Tahun Retensi': `${r.retentionStartYear}-${r.retentionEndYear}`,
      'Nasib Akhir': r.finalFate,
      'Status Arsip': r.archiveStatus,
    }));
    appendSheetFromRecords(wb, 'Surat Masuk', masukRows);
  }

  // Sheet 3: Surat Keluar
  if (config.scope === 'semua' || config.scope === 'keluar') {
    const keluarRows = dataset.suratKeluar.map((r, idx) => ({
      No: idx + 1,
      'Nomor Surat': r.letterNumber,
      'Tanggal Surat': r.letterDate,
      'Instansi Tujuan': r.originOrDestination,
      'Perihal Surat': r.subject,
      'Kode Klasifikasi': r.classificationCode,
      'Sifat Surat': r.urgency,
      'Diteruskan Kepada': r.disposedTo || '-',
      'Status Proses': r.processStatus,
      'Tahun Retensi': `${r.retentionStartYear}-${r.retentionEndYear}`,
      'Nasib Akhir': r.finalFate,
      'Status Arsip': r.archiveStatus,
    }));
    appendSheetFromRecords(wb, 'Surat Keluar', keluarRows);
  }

  // Sheet 4: Disposisi
  if (config.scope === 'semua' || config.scope === 'disposisi') {
    const disposisiRows = dataset.disposisi.map((r, idx) => ({
      No: idx + 1,
      'Nomor Surat': r.letterNumber,
      'Jenis Surat': r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar',
      'Tanggal Surat': r.letterDate,
      'Tanggal Disposisi': r.dispositionDate || r.letterDate,
      'Asal / Tujuan': r.originOrDestination,
      Perihal: r.subject,
      'Sifat Surat': r.urgency,
      'Diteruskan Kepada': r.disposedTo || '-',
      'Status Pemrosesan': r.processStatus,
      'Instruksi Pimpinan / Catatan': r.dispositionInstruction || '-',
    }));
    appendSheetFromRecords(wb, 'Disposisi', disposisiRows);
  }

  // Sheet 5: Arsip Dimusnahkan & Penyusutan
  if (config.scope === 'semua' || config.scope === 'dimusnahkan') {
    const dimusnahkanRows = dataset.penyusutanGabungan.map((r, idx) => ({
      No: idx + 1,
      'Nomor Surat': r.letterNumber,
      'Jenis Surat': r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar',
      'Tanggal Surat': r.letterDate,
      'Asal / Tujuan': r.originOrDestination,
      'Perihal Arsip': r.subject,
      'Kode Klasifikasi': r.classificationCode,
      'Tahun Awal': r.retentionStartYear,
      'Tahun Pemusnahan': r.retentionEndYear,
      'Masa Simpan (Tahun)': Math.max(0, r.retentionEndYear - r.retentionStartYear),
      'Nasib Akhir': r.finalFate,
      'Status Penyusutan':
        r.archiveStatus === 'Dimusnahkan' ? 'Telah Dimusnahkan' : 'Siap Dimusnahkan',
      'No. Berita Acara': r.destructionMinutesNumber || '-',
      'Tanggal Dimusnahkan': r.destroyedAt || '-',
      'Catatan Arsiparis': r.archivistNotes || '-',
    }));
    appendSheetFromRecords(wb, 'Arsip Dimusnahkan', dimusnahkanRows);
  }

  // Sheet 6: Master Semua Data
  if (config.scope === 'semua') {
    const masterRows = dataset.filteredAll.map((r, idx) => ({
      No: idx + 1,
      ID: r.id,
      'Jenis Surat': r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar',
      'Nomor Surat': r.letterNumber,
      'Tanggal Surat': r.letterDate,
      'Tanggal Diterima': r.receivedDate || r.letterDate,
      'Asal / Tujuan': r.originOrDestination,
      Perihal: r.subject,
      'Kode Klasifikasi': r.classificationCode,
      Sifat: r.urgency,
      'Diteruskan Kepada': r.disposedTo || '-',
      'Status Proses': r.processStatus,
      'Instruksi Disposisi': r.dispositionInstruction || '-',
      'Tahun Awal Retensi': r.retentionStartYear,
      'Tahun Akhir Retensi': r.retentionEndYear,
      'Nasib Akhir': r.finalFate,
      'Status Arsip': r.archiveStatus,
      'No. Berita Acara Musnah': r.destructionMinutesNumber || '-',
      'Tanggal Dimusnahkan': r.destroyedAt || '-',
      'Catatan Arsiparis': r.archivistNotes || '-',
    }));
    appendSheetFromRecords(wb, 'Semua Data Arsip', masterRows);
  }

  const filename = `Ekspor_Data_ArsipHub_${config.scope}_${todayIso}.xlsx`;
  XLSX.writeFile(wb, filename);
  return { filename, dataset };
}

export function exportArchiveToCsv(
  records: ArchiveRecord[],
  config: ReportConfig,
  searchQuery = ''
): string {
  const dataset = buildReportDataset(records, config, searchQuery);
  let targetList = dataset.filteredAll;
  if (config.scope === 'masuk') targetList = dataset.suratMasuk;
  else if (config.scope === 'keluar') targetList = dataset.suratKeluar;
  else if (config.scope === 'disposisi') targetList = dataset.disposisi;
  else if (config.scope === 'dimusnahkan') targetList = dataset.penyusutanGabungan;

  const rows = targetList.map((r, idx) => ({
    No: idx + 1,
    Jenis: r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar',
    Nomor_Surat: r.letterNumber,
    Tanggal_Surat: r.letterDate,
    Asal_Tujuan: r.originOrDestination,
    Perihal: r.subject,
    Klasifikasi: r.classificationCode,
    Sifat: r.urgency,
    Disposisi_Kepada: r.disposedTo || '-',
    Status_Proses: r.processStatus,
    Retensi: `${r.retentionStartYear}-${r.retentionEndYear}`,
    Status_Arsip: r.archiveStatus,
    No_BA_Musnah: r.destructionMinutesNumber || '-',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayIso = new Date().toISOString().slice(0, 10);
  const filename = `Data_ArsipHub_${config.scope}_${todayIso}.csv`;
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}
