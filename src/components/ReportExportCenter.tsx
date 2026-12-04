import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  Settings2,
  Table,
  X,
} from 'lucide-react';
import { ArchiveRecord, ReportConfig, ReportScope } from '../types/archive';
import {
  buildReportDataset,
  exportArchiveToCsv,
  exportArchiveToExcel,
  formatIndonesianDate,
  formatLongIndonesianDate,
  generateAutomaticPdfReport,
  getScopeLabel,
} from '../utils/reportGenerators';

interface ReportExportCenterProps {
  records: ArchiveRecord[];
  config: ReportConfig;
  onChangeConfig: React.Dispatch<React.SetStateAction<ReportConfig>>;
  onNotify: (message: string) => void;
  onOpenDetail?: (record: ArchiveRecord) => void;
}

const SCOPE_OPTIONS: { id: ReportScope; label: string }[] = [
  { id: 'semua', label: 'Laporan Lengkap' },
  { id: 'masuk', label: 'Surat Masuk' },
  { id: 'keluar', label: 'Surat Keluar' },
  { id: 'disposisi', label: 'Disposisi' },
  { id: 'dimusnahkan', label: 'Dimusnahkan' },
];

export const ReportExportCenter: React.FC<ReportExportCenterProps> = ({
  records,
  config,
  onChangeConfig,
  onNotify,
  onOpenDetail,
}) => {
  const [showHeaderSettings, setShowHeaderSettings] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const dataset = useMemo(
    () => buildReportDataset(records, config, searchQuery),
    [records, config, searchQuery]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const applyPeriodPreset = (preset: 'all' | '2026' | 'q4' | 'dec') => {
    if (preset === 'all') {
      onChangeConfig((prev) => ({ ...prev, dateFrom: '', dateTo: '' }));
    } else if (preset === '2026') {
      onChangeConfig((prev) => ({
        ...prev,
        dateFrom: '2026-01-01',
        dateTo: '2026-12-31',
      }));
    } else if (preset === 'q4') {
      onChangeConfig((prev) => ({
        ...prev,
        dateFrom: '2026-10-01',
        dateTo: '2026-12-31',
      }));
    } else {
      onChangeConfig((prev) => ({
        ...prev,
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }));
    }
  };

  const handleDownloadPdf = () => {
    const { filename } = generateAutomaticPdfReport(records, config, searchQuery);
    onNotify(`Laporan PDF otomatis berhasil diunduh: ${filename}`);
  };

  const handleDownloadExcel = () => {
    const { filename } = exportArchiveToExcel(records, config, searchQuery);
    onNotify(`Workbook Excel multi-sheet berhasil diekspor: ${filename}`);
  };

  const handleDownloadCsv = () => {
    const filename = exportArchiveToCsv(records, config, searchQuery);
    onNotify(`Data CSV berhasil diekspor: ${filename}`);
  };

  const excelSheetsList = useMemo(() => {
    const sheets = ['Ringkasan'];
    if (config.scope === 'semua' || config.scope === 'masuk') sheets.push('Surat Masuk');
    if (config.scope === 'semua' || config.scope === 'keluar') sheets.push('Surat Keluar');
    if (config.scope === 'semua' || config.scope === 'disposisi') sheets.push('Disposisi');
    if (config.scope === 'semua' || config.scope === 'dimusnahkan') {
      sheets.push('Arsip Dimusnahkan');
    }
    if (config.scope === 'semua') sheets.push('Semua Data Arsip');
    return sheets;
  }, [config.scope]);

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pusat Output Laporan Otomatis PDF & Ekspor Excel
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Laporan disusun otomatis dari data terbaru surat masuk, surat keluar, disposisi pimpinan, dan arsip dimusnahkan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowHeaderSettings((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {showHeaderSettings ? 'Tutup Pengaturan Kop' : 'Atur Kop & Pejabat'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Table className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Ekspor Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Unduh Laporan PDF
            </button>
          </div>
        </div>

        {/* Document Search Bar inside Report Output Center */}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label
              htmlFor="report-doc-search"
              className="text-[11px] font-semibold text-slate-600"
            >
              Cari Dokumen / Surat dalam Laporan
            </label>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {searchQuery.trim()
                ? `Ditemukan ${dataset.summary.totalRecords} dari ${records.length} dokumen`
                : `Total ${dataset.summary.totalRecords} dokumen tercatat`}
            </span>
          </div>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="report-doc-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor surat, perihal, instansi, kode klasifikasi, disposisi, catatan, atau no. berita acara..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Hapus kata kunci pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scope & Date Filter Bar */}
        <div className="mt-4 flex flex-col gap-4 border-t border-slate-100 pt-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <span className="block text-[11px] font-semibold text-slate-600">
              Cakupan Data Laporan
            </span>
            <div className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeConfig((prev) => ({ ...prev, scope: opt.id }))}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    config.scope === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-[11px] font-semibold text-slate-600">
                Preset Periode
              </span>
              <div className="mt-1.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => applyPeriodPreset('all')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    !config.dateFrom && !config.dateTo
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset('2026')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    config.dateFrom === '2026-01-01' && config.dateTo === '2026-12-31'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tahun 2026
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset('q4')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    config.dateFrom === '2026-10-01' && config.dateTo === '2026-12-31'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Triwulan IV
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset('dec')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    config.dateFrom === '2026-12-01' && config.dateTo === '2026-12-31'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Des 2026
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={config.dateFrom}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, dateFrom: e.target.value }))
                }
                className="mt-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={config.dateTo}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, dateTo: e.target.value }))
                }
                className="mt-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={config.includeReadyToDestroyInDestroyedSection}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  includeReadyToDestroyInDestroyedSection: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>
              Sertakan arsip berstatus Siap Dimusnahkan pada daftar penyusutan
            </span>
          </label>

          <div className="text-xs text-slate-500">
            Sheet Excel yang akan dibuat:{' '}
            <span className="font-medium text-slate-800">
              {excelSheetsList.join(' · ')}
            </span>
          </div>
        </div>

        {showHeaderSettings && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Nama Instansi / Organisasi (Kop Atas)
              </label>
              <input
                type="text"
                value={config.institutionName}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    institutionName: e.target.value,
                  }))
                }
                placeholder="Contoh: Instansi / Organisasi / Sekolah"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Unit Kerja / Bagian
              </label>
              <input
                type="text"
                value={config.unitName}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, unitName: e.target.value }))
                }
                placeholder="Bagian Tata Usaha / Kearsipan"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Nomor Laporan Otomatis
              </label>
              <input
                type="text"
                value={config.reportNumber}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, reportNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Alamat Instansi (Opsional)
              </label>
              <input
                type="text"
                value={config.institutionAddress}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    institutionAddress: e.target.value,
                  }))
                }
                placeholder="Kosongkan jika tidak diperlukan"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Kota / Tempat Tanda Tangan (Opsional)
              </label>
              <input
                type="text"
                value={config.city}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, city: e.target.value }))
                }
                placeholder="Kosongkan untuk titik-titik manual"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Nama &amp; NIP Pimpinan (Kosongkan agar netral)
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={config.leaderName}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, leaderName: e.target.value }))
                  }
                  placeholder="Kosong (tanda tangan manual)"
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={config.leaderNip}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, leaderNip: e.target.value }))
                  }
                  placeholder="NIP (opsional)"
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Nama &amp; NIP Pengelola / Arsiparis (Kosongkan agar netral)
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={config.archivistName}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, archivistName: e.target.value }))
                  }
                  placeholder="Kosong (tanda tangan manual)"
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={config.archivistNip}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, archivistNip: e.target.value }))
                  }
                  placeholder="NIP (opsional)"
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live A4 Report Document Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-100/70 p-4 sm:p-6">
        <div className="mx-auto mb-3 flex max-w-[960px] items-center justify-between text-xs text-slate-500">
          <span>
            Pratinjau Dokumen Laporan Otomatis · Sinkron real-time dengan basis data arsip
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Halaman
          </button>
        </div>

        <div className="mx-auto max-w-[960px] rounded-lg border border-slate-300 bg-white p-6 sm:p-10 shadow-sm">
          {/* Kop Surat */}
          <div className="border-b-2 border-slate-900 pb-3 text-center">
            <p className="text-sm font-bold tracking-wide text-slate-900 uppercase">
              {config.institutionName.trim() || 'SISTEM KEARSIPAN & TATA PERSURATAN'}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-blue-900">
              {config.unitName.trim() || 'Bagian Tata Persuratan, Disposisi & Pengelolaan Arsip'}
            </p>
            {config.institutionAddress.trim() && (
              <p className="mt-0.5 text-[11px] text-slate-600">
                {config.institutionAddress}
              </p>
            )}
          </div>
          <div className="mt-0.5 border-b border-slate-900" />

          {/* Judul Laporan */}
          <div className="mt-6 text-center">
            <h3 className="text-base font-bold text-slate-900">
              LAPORAN REKAPITULASI KEARSIPAN & PERSURATAN
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">{getScopeLabel(config.scope)}</p>
          </div>

          {/* Metadata Laporan */}
          <div className="mt-5 grid grid-cols-1 gap-2 border-y border-slate-200 py-3 text-xs sm:grid-cols-2">
            <div className="flex gap-2">
              <span className="w-28 font-semibold text-slate-600">Nomor Laporan</span>
              <span className="font-mono text-slate-900">
                : {config.reportNumber || '-'}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-28 font-semibold text-slate-600">Tanggal Cetak</span>
              <span className="font-mono text-slate-900">
                : {formatLongIndonesianDate(todayIso)}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-28 font-semibold text-slate-600">Periode Data</span>
              <span className="font-mono text-slate-900">
                :{' '}
                {!config.dateFrom && !config.dateTo
                  ? 'Seluruh Periode Tercatat'
                  : `${formatIndonesianDate(config.dateFrom)} s.d. ${formatIndonesianDate(config.dateTo)}`}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-28 font-semibold text-slate-600">Total Dokumen</span>
              <span className="font-mono text-slate-900 tabular-nums">
                : {dataset.summary.totalRecords} arsip tercatat
              </span>
            </div>
            {searchQuery.trim() && (
              <div className="flex gap-2 sm:col-span-2">
                <span className="w-28 font-semibold text-slate-600">Kata Kunci Cari</span>
                <span className="font-mono text-blue-800">
                  : &ldquo;{searchQuery.trim()}&rdquo;
                </span>
              </div>
            )}
          </div>

          {/* Ringkasan Eksekutif */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Surat Masuk
                  </th>
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Surat Keluar
                  </th>
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Dalam Disposisi
                  </th>
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Selesai / Diarsipkan
                  </th>
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Siap Dimusnahkan
                  </th>
                  <th className="border border-slate-700 px-3 py-2 text-center font-semibold">
                    Telah Dimusnahkan
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-slate-50 font-mono text-slate-900 tabular-nums">
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold">
                    {dataset.summary.totalMasuk} berkas
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold">
                    {dataset.summary.totalKeluar} berkas
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold">
                    {dataset.summary.menungguDisposisi + dataset.summary.sedangDiproses}{' '}
                    berkas
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold">
                    {dataset.summary.selesai + dataset.summary.diarsipkan} berkas
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold text-amber-700">
                    {dataset.summary.siapDimusnahkan} berkas
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-semibold text-red-700">
                    {dataset.summary.telahDimusnahkan} berkas
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Section A: Surat Masuk */}
          {(config.scope === 'semua' || config.scope === 'masuk') && (
            <div className="mt-7">
              <div className="mb-2 flex items-baseline justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  A. REKAPITULASI SURAT MASUK ({dataset.suratMasuk.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-200 text-[11px]">
                  <thead>
                    <tr className="bg-blue-950 text-white">
                      <th className="border border-blue-900 px-2.5 py-1.5 text-center">No</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Nomor Surat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Tgl. Surat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Pengirim</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Perihal</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-center">Sifat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.suratMasuk.length > 0 ? (
                      dataset.suratMasuk.map((r, i) => (
                        <tr
                          key={r.id}
                          onClick={() => onOpenDetail?.(r)}
                          className={`even:bg-slate-50/70 ${
                            onOpenDetail ? 'cursor-pointer hover:bg-blue-50/60' : ''
                          }`}
                        >
                          <td className="border border-slate-200 px-2.5 py-1.5 text-center font-mono tabular-nums">
                            {i + 1}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-slate-900">
                            {r.letterNumber}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                            {formatIndonesianDate(r.letterDate)}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-800">
                            {r.originOrDestination}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-900">
                            {r.subject}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-center">
                            {r.urgency}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5">
                            {r.processStatus} · {r.archiveStatus}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={7}
                          className="border border-slate-200 px-3 py-3 text-center text-slate-500"
                        >
                          Tidak ada data surat masuk pada periode laporan ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section B: Surat Keluar */}
          {(config.scope === 'semua' || config.scope === 'keluar') && (
            <div className="mt-7">
              <div className="mb-2 flex items-baseline justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  B. REKAPITULASI SURAT KELUAR ({dataset.suratKeluar.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-200 text-[11px]">
                  <thead>
                    <tr className="bg-blue-950 text-white">
                      <th className="border border-blue-900 px-2.5 py-1.5 text-center">No</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Nomor Surat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Tgl. Surat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Tujuan</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Perihal</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-center">Sifat</th>
                      <th className="border border-blue-900 px-2.5 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.suratKeluar.length > 0 ? (
                      dataset.suratKeluar.map((r, i) => (
                        <tr
                          key={r.id}
                          onClick={() => onOpenDetail?.(r)}
                          className={`even:bg-slate-50/70 ${
                            onOpenDetail ? 'cursor-pointer hover:bg-blue-50/60' : ''
                          }`}
                        >
                          <td className="border border-slate-200 px-2.5 py-1.5 text-center font-mono tabular-nums">
                            {i + 1}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-slate-900">
                            {r.letterNumber}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                            {formatIndonesianDate(r.letterDate)}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-800">
                            {r.originOrDestination}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-900">
                            {r.subject}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-center">
                            {r.urgency}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5">
                            {r.processStatus} · {r.archiveStatus}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={7}
                          className="border border-slate-200 px-3 py-3 text-center text-slate-500"
                        >
                          Tidak ada data surat keluar pada periode laporan ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section C: Disposisi */}
          {(config.scope === 'semua' || config.scope === 'disposisi') && (
            <div className="mt-7">
              <div className="mb-2 flex items-baseline justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  C. REKAPITULASI DISPOSISI & TINDAK LANJUT ({dataset.disposisi.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-200 text-[11px]">
                  <thead>
                    <tr className="bg-teal-900 text-white">
                      <th className="border border-teal-800 px-2.5 py-1.5 text-center">No</th>
                      <th className="border border-teal-800 px-2.5 py-1.5 text-left">Nomor & Jenis</th>
                      <th className="border border-teal-800 px-2.5 py-1.5 text-left">Perihal</th>
                      <th className="border border-teal-800 px-2.5 py-1.5 text-left">Diteruskan Kepada</th>
                      <th className="border border-teal-800 px-2.5 py-1.5 text-left">Instruksi Disposisi</th>
                      <th className="border border-teal-800 px-2.5 py-1.5 text-left">Status Proses</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.disposisi.length > 0 ? (
                      dataset.disposisi.map((r, i) => (
                        <tr
                          key={r.id}
                          onClick={() => onOpenDetail?.(r)}
                          className={`even:bg-slate-50/70 ${
                            onOpenDetail ? 'cursor-pointer hover:bg-blue-50/60' : ''
                          }`}
                        >
                          <td className="border border-slate-200 px-2.5 py-1.5 text-center font-mono tabular-nums">
                            {i + 1}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-slate-900">
                            {r.letterNumber}
                            <div className="font-sans text-[10px] text-slate-500">
                              {r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
                            </div>
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-900">
                            {r.subject}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-800">
                            {r.disposedTo || '-'}
                            <div className="font-mono text-[10px] text-slate-500">
                              {formatIndonesianDate(r.dispositionDate || r.letterDate)}
                            </div>
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-slate-700">
                            {r.dispositionInstruction || '-'}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 font-medium text-slate-900">
                            {r.processStatus}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-slate-200 px-3 py-3 text-center text-slate-500"
                        >
                          Tidak ada data disposisi pada periode laporan ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section D: Arsip Dimusnahkan */}
          {(config.scope === 'semua' || config.scope === 'dimusnahkan') && (
            <div className="mt-7">
              <div className="mb-2 flex items-baseline justify-between">
                <h4 className="text-xs font-bold text-slate-900">
                  D. DAFTAR ARSIP DIMUSNAHKAN & PENYUSUTAN (
                  {dataset.penyusutanGabungan.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-200 text-[11px]">
                  <thead>
                    <tr className="bg-red-900 text-white">
                      <th className="border border-red-800 px-2.5 py-1.5 text-center">No</th>
                      <th className="border border-red-800 px-2.5 py-1.5 text-left">Nomor & Jenis</th>
                      <th className="border border-red-800 px-2.5 py-1.5 text-left">Perihal Arsip</th>
                      <th className="border border-red-800 px-2.5 py-1.5 text-center">Retensi</th>
                      <th className="border border-red-800 px-2.5 py-1.5 text-left">
                        Status & Berita Acara
                      </th>
                      <th className="border border-red-800 px-2.5 py-1.5 text-left">
                        Catatan Pemusnahan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.penyusutanGabungan.length > 0 ? (
                      dataset.penyusutanGabungan.map((r, i) => {
                        const isDestroyed = r.archiveStatus === 'Dimusnahkan';
                        return (
                          <tr
                            key={r.id}
                            onClick={() => onOpenDetail?.(r)}
                            className={`even:bg-slate-50/70 ${
                              onOpenDetail ? 'cursor-pointer hover:bg-blue-50/60' : ''
                            }`}
                          >
                            <td className="border border-slate-200 px-2.5 py-1.5 text-center font-mono tabular-nums">
                              {i + 1}
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5 font-mono text-slate-900">
                              {r.letterNumber}
                              <div className="font-sans text-[10px] text-slate-500">
                                {r.type === 'masuk' ? 'Masuk' : 'Keluar'}
                              </div>
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5 text-slate-900">
                              {r.subject}
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5 text-center font-mono tabular-nums whitespace-nowrap">
                              {r.retentionStartYear}–{r.retentionEndYear}
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5">
                              {isDestroyed ? (
                                <div>
                                  <span className="font-semibold text-red-700">
                                    Telah Dimusnahkan
                                  </span>
                                  <div className="font-mono text-[10px] text-slate-600">
                                    {r.destructionMinutesNumber || '-'} ·{' '}
                                    {formatIndonesianDate(r.destroyedAt)}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <span className="font-semibold text-amber-700">
                                    Siap Dimusnahkan
                                  </span>
                                  <div className="text-[10px] text-slate-600">
                                    Nasib: {r.finalFate}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5 text-slate-700">
                              {r.archivistNotes || '-'}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-slate-200 px-3 py-3 text-center text-slate-500"
                        >
                          Tidak ada arsip dimusnahkan atau siap musnah pada periode ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Blok Tanda Tangan (Kosong secara bawaan untuk dipakai umum) */}
          <div className="mt-10 grid grid-cols-1 gap-8 pt-4 text-xs text-slate-800 sm:grid-cols-2">
            <div>
              <p>Mengetahui,</p>
              <p className="font-medium">Pimpinan / Penanggung Jawab</p>
              <div className="mt-14">
                {config.leaderName.trim() ? (
                  <>
                    <p className="font-bold text-slate-900 underline decoration-slate-400 underline-offset-4">
                      {config.leaderName}
                    </p>
                    {config.leaderNip.trim() && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                        NIP. {config.leaderNip}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="font-mono text-xs text-slate-400">
                    ( ........................................ )
                  </p>
                )}
              </div>
            </div>

            <div className="sm:pl-12">
              <p>
                {config.city.trim() ? `${config.city.trim()}, ` : '........................, '}
                {formatLongIndonesianDate(todayIso)}
              </p>
              <p className="font-medium">Pengelola Arsip / Penyusun</p>
              <div className="mt-14">
                {config.archivistName.trim() ? (
                  <>
                    <p className="font-bold text-slate-900 underline decoration-slate-400 underline-offset-4">
                      {config.archivistName}
                    </p>
                    {config.archivistNip.trim() && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                        NIP. {config.archivistNip}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="font-mono text-xs text-slate-400">
                    ( ........................................ )
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
