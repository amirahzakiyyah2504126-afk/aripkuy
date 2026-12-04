import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  ClipboardCheck,
  Eye,
  PenSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  CLASSIFICATION_SUGGESTIONS,
  CURRENT_ARCHIVE_YEAR,
  isReadyForDestruction,
  resolveClassificationName,
} from '../data/seedArchives';
import { ArchiveRecord, LetterType, UserRole, WorkflowStatus } from '../types/archive';
import {
  canRoleCreateLetter,
  canRoleDeleteLetter,
  canRoleDisposeLetter,
  canRoleEditLetter,
  canRoleHandleDisposition,
  canRoleManageArchive,
  canRoleReviewLetter,
  canRoleSubmitToLeader,
} from '../utils/rbac';
import { formatIndonesianDate } from '../utils/reportGenerators';
import { WorkflowBadge } from './WorkflowBadge';

export type CorrespondenceTableViewMode =
  | 'standard'
  | 'archivist_queue'
  | 'archivist_storage'
  | 'archivist_retention';

interface CorrespondenceTableProps {
  title: string;
  subtitle: string;
  records: ArchiveRecord[];
  currentRole: UserRole;
  viewMode?: CorrespondenceTableViewMode;
  allowedStatusOptions?: WorkflowStatus[];
  showCreateButton?: boolean;
  onCreateNew?: (type: LetterType) => void;
  onOpenDetail: (record: ArchiveRecord) => void;
  onEditLetter?: (record: ArchiveRecord) => void;
  onSubmitToLeader?: (record: ArchiveRecord) => void;
  onDeleteDraft?: (record: ArchiveRecord) => void;
  onOpenReview?: (record: ArchiveRecord) => void;
  onOpenDisposition?: (record: ArchiveRecord) => void;
  onOpenHandlerAction?: (record: ArchiveRecord) => void;
  onOpenRetention?: (record: ArchiveRecord) => void;
}

type SortField =
  | 'letterDate'
  | 'updatedAt'
  | 'archivedAt'
  | 'retentionEndYear'
  | 'letterNumber'
  | 'subject'
  | 'workflowStatus';

export const CorrespondenceTable: React.FC<CorrespondenceTableProps> = ({
  title,
  subtitle,
  records,
  currentRole,
  viewMode = 'standard',
  allowedStatusOptions,
  showCreateButton = false,
  onCreateNew,
  onOpenDetail,
  onEditLetter,
  onSubmitToLeader,
  onDeleteDraft,
  onOpenReview,
  onOpenDisposition,
  onOpenHandlerAction,
  onOpenRetention,
}) => {
  const isArchivistMode = viewMode !== 'standard';
  const defaultSort: SortField = isArchivistMode ? 'updatedAt' : 'letterDate';

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'semua' | 'masuk' | 'keluar'>('semua');
  const [statusFilter, setStatusFilter] = useState<string>('semua');
  const [classificationFilter, setClassificationFilter] = useState<string>('semua');
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<string>('semua');
  const [retentionModeFilter, setRetentionModeFilter] = useState<string>('semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortField, setSortField] = useState<SortField>(defaultSort);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setSortField(isArchivistMode ? 'updatedAt' : 'letterDate');
    setSortDir('desc');
    setStatusFilter('semua');
    setClassificationFilter('semua');
    setArchiveStatusFilter('semua');
    setRetentionModeFilter('semua');
  }, [viewMode, isArchivistMode]);

  const uniqueStatuses = useMemo(() => {
    if (allowedStatusOptions && allowedStatusOptions.length > 0) {
      return allowedStatusOptions;
    }
    const set = new Set<WorkflowStatus>();
    for (const r of records) set.add(r.workflowStatus);
    return Array.from(set);
  }, [records, allowedStatusOptions]);

  const uniqueClassifications = useMemo(() => {
    const map = new Map<string, string>();
    for (const sug of CLASSIFICATION_SUGGESTIONS) {
      map.set(sug.code, resolveClassificationName(sug.code));
    }
    for (const r of records) {
      if (r.classificationCode && !map.has(r.classificationCode)) {
        map.set(
          r.classificationCode,
          resolveClassificationName(r.classificationCode, r.classificationName)
        );
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [records]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((r) => {
        if (typeFilter !== 'semua' && r.type !== typeFilter) return false;
        if (statusFilter !== 'semua' && r.workflowStatus !== statusFilter) return false;
        if (
          viewMode === 'archivist_storage' &&
          classificationFilter !== 'semua' &&
          !r.classificationCode.startsWith(classificationFilter)
        ) {
          return false;
        }
        if (
          (viewMode === 'archivist_storage' || viewMode === 'archivist_retention') &&
          archiveStatusFilter !== 'semua' &&
          r.archiveStatus !== archiveStatusFilter
        ) {
          return false;
        }
        if (viewMode === 'archivist_retention' && retentionModeFilter !== 'semua') {
          if (retentionModeFilter === 'dalam_retensi') {
            if (r.workflowStatus !== 'Dalam Masa Retensi') return false;
          } else if (retentionModeFilter === 'mendekati_akhir') {
            if (
              r.archiveStatus === 'Dimusnahkan' ||
              r.finalFate === 'Permanen' ||
              r.retentionEndYear > CURRENT_ARCHIVE_YEAR + 1
            ) {
              return false;
            }
          } else if (retentionModeFilter === 'usulan_musnah') {
            if (
              r.workflowStatus !== 'Jadwal Usulan Pemusnahan' &&
              !isReadyForDestruction(r)
            ) {
              return false;
            }
          } else if (retentionModeFilter === 'permanen') {
            if (r.finalFate !== 'Permanen') return false;
          } else if (retentionModeFilter === 'dimusnahkan') {
            if (r.archiveStatus !== 'Dimusnahkan') return false;
          }
        }
        const compareDate =
          viewMode === 'archivist_storage' && r.archivedAt ? r.archivedAt : r.letterDate;
        if (dateFrom && compareDate < dateFrom && r.letterDate < dateFrom) return false;
        if (dateTo && compareDate > dateTo && r.letterDate > dateTo) return false;

        if (!q) return true;
        return (
          r.letterNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q) ||
          r.originOrDestination.toLowerCase().includes(q) ||
          r.classificationCode.toLowerCase().includes(q) ||
          (r.classificationName || '').toLowerCase().includes(q) ||
          (r.storageLocation || '').toLowerCase().includes(q) ||
          (r.storageCode || '').toLowerCase().includes(q) ||
          r.disposedTo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let valA: string | number = '';
        let valB: string | number = '';
        if (sortField === 'retentionEndYear') {
          valA = a.retentionEndYear;
          valB = b.retentionEndYear;
          return sortDir === 'asc' ? valA - valB : valB - valA;
        }
        if (sortField === 'updatedAt') {
          valA = a.forwardedToArchivistAt || a.updatedAt || a.letterDate;
          valB = b.forwardedToArchivistAt || b.updatedAt || b.letterDate;
        } else if (sortField === 'archivedAt') {
          valA = a.archivedAt || a.updatedAt || a.letterDate;
          valB = b.archivedAt || b.updatedAt || b.letterDate;
        } else {
          valA = a[sortField] || '';
          valB = b[sortField] || '';
        }
        const cmp = String(valA).localeCompare(String(valB));
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [
    records,
    typeFilter,
    statusFilter,
    classificationFilter,
    archiveStatusFilter,
    retentionModeFilter,
    viewMode,
    dateFrom,
    dateTo,
    searchQuery,
    sortField,
    sortDir,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    typeFilter,
    statusFilter,
    classificationFilter,
    archiveStatusFilter,
    retentionModeFilter,
    dateFrom,
    dateTo,
    pageSize,
    records.length,
  ]);

  const totalItems = filteredAndSorted.length;
  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedRecords =
    pageSize <= 0
      ? filteredAndSorted
      : filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'letterDate' || field === 'updatedAt' || field === 'archivedAt' ? 'desc' : 'asc');
    }
  };

  const renderStandardHeaders = () => (
    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
      <th className="px-4 py-3 text-center">No</th>
      <th className="px-4 py-3">
        <button
          type="button"
          onClick={() => toggleSort('letterNumber')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          Nomor Surat
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-4 py-3">
        <button
          type="button"
          onClick={() => toggleSort('letterDate')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          Tanggal Surat
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-4 py-3">
        <button
          type="button"
          onClick={() => toggleSort('subject')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          Perihal
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-4 py-3 whitespace-nowrap">Jenis Surat</th>
      <th className="px-4 py-3 whitespace-nowrap">
        {viewMode === 'archivist_queue' ? 'Asal / Pengirim' : 'Pengirim / Penerima'}
      </th>
      {viewMode === 'archivist_queue' && (
        <th className="px-4 py-3 whitespace-nowrap">
          <button
            type="button"
            onClick={() => toggleSort('updatedAt')}
            className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
          >
            Tgl. Diteruskan Pengolah
            <ArrowUpDown className="h-3 w-3" />
          </button>
        </th>
      )}
      <th className="px-4 py-3">
        <button
          type="button"
          onClick={() => toggleSort('workflowStatus')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          {viewMode === 'archivist_queue' ? 'Status Pengarsipan' : 'Status'}
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-5 py-3 text-right">Aksi</th>
    </tr>
  );

  const renderStorageHeaders = () => (
    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
      <th className="px-4 py-3 text-center">No</th>
      <th className="px-4 py-3">
        <button
          type="button"
          onClick={() => toggleSort('letterNumber')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          Nomor Surat
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-4 py-3">Perihal</th>
      <th className="px-4 py-3 whitespace-nowrap">Jenis</th>
      <th className="px-4 py-3 whitespace-nowrap">Klasifikasi &amp; Kode</th>
      <th className="px-4 py-3 whitespace-nowrap">Tgl. Surat / Arsip</th>
      <th className="px-4 py-3 whitespace-nowrap">Lokasi Penyimpanan</th>
      <th className="px-4 py-3 whitespace-nowrap">Status Arsip</th>
      <th className="px-4 py-3 whitespace-nowrap">
        <button
          type="button"
          onClick={() => toggleSort('retentionEndYear')}
          className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
        >
          Masa Retensi
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </th>
      <th className="px-5 py-3 text-right">Aksi</th>
    </tr>
  );

  const colSpanCount =
    viewMode === 'archivist_storage' || viewMode === 'archivist_retention'
      ? 10
      : viewMode === 'archivist_queue'
        ? 9
        : 8;

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>

        {showCreateButton && canRoleCreateLetter(currentRole) && onCreateNew && (
          <button
            type="button"
            onClick={() => onCreateNew('masuk')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Surat Baru
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 lg:grid-cols-12 lg:items-center">
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              viewMode === 'archivist_storage'
                ? 'Cari nomor surat, perihal, klasifikasi, lokasi simpan...'
                : 'Cari nomor surat, perihal, pengirim/penerima...'
            }
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:col-span-8 lg:justify-end">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'semua' | 'masuk' | 'keluar')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="semua">Semua Jenis</option>
            <option value="masuk">Surat Masuk</option>
            <option value="keluar">Surat Keluar</option>
          </select>

          {viewMode === 'archivist_storage' && (
            <select
              value={classificationFilter}
              onChange={(e) => setClassificationFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="semua">Semua Klasifikasi</option>
              {uniqueClassifications.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} — {name}
                </option>
              ))}
            </select>
          )}

          {(viewMode === 'archivist_storage' || viewMode === 'archivist_retention') && (
            <select
              value={archiveStatusFilter}
              onChange={(e) => setArchiveStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="semua">Semua Status Arsip</option>
              <option value="Aktif">Aktif</option>
              <option value="Inaktif">Inaktif</option>
              <option value="Diperbaiki">Diperbaiki</option>
              <option value="Dimusnahkan">Dimusnahkan</option>
            </select>
          )}

          {viewMode === 'archivist_retention' && (
            <select
              value={retentionModeFilter}
              onChange={(e) => setRetentionModeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="semua">Semua Status Retensi</option>
              <option value="dalam_retensi">Dalam Masa Retensi</option>
              <option value="mendekati_akhir">Mendekati / Lewat Akhir Retensi</option>
              <option value="usulan_musnah">Jadwal Usulan Pemusnahan</option>
              <option value="permanen">Arsip Permanen</option>
              <option value="dimusnahkan">Telah Dimusnahkan</option>
            </select>
          )}

          {viewMode !== 'archivist_retention' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="semua">Semua Status</option>
              {uniqueStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Dari tanggal"
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
            />
            <span>–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Sampai tanggal"
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            {viewMode === 'archivist_storage' || viewMode === 'archivist_retention'
              ? renderStorageHeaders()
              : renderStandardHeaders()}
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {pagedRecords.length > 0 ? (
              pagedRecords.map((r, idx) => {
                const rowNum = pageSize <= 0 ? idx + 1 : (safePage - 1) * pageSize + idx + 1;
                const showEdit = canRoleEditLetter(currentRole, r) && onEditLetter;
                const showSubmit = canRoleSubmitToLeader(currentRole, r) && onSubmitToLeader;
                const showDelete = canRoleDeleteLetter(currentRole, r) && onDeleteDraft;
                const showReview = canRoleReviewLetter(currentRole, r) && onOpenReview;
                const showDispose = canRoleDisposeLetter(currentRole, r) && onOpenDisposition;
                const showHandle = canRoleHandleDisposition(currentRole, r) && onOpenHandlerAction;
                const showManageArchive = canRoleManageArchive(currentRole, r) && onOpenRetention;

                if (viewMode === 'archivist_storage' || viewMode === 'archivist_retention') {
                  const classNameLabel = resolveClassificationName(
                    r.classificationCode,
                    r.classificationName
                  );
                  const nearingEnd =
                    r.archiveStatus !== 'Dimusnahkan' &&
                    r.finalFate !== 'Permanen' &&
                    r.retentionEndYear <= CURRENT_ARCHIVE_YEAR + 1;

                  return (
                    <tr key={r.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-4 py-3 align-top text-center font-mono text-[11px] text-slate-500 tabular-nums">
                        {rowNum}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {r.letterNumber}
                        <div className="mt-0.5 font-sans text-[10px] font-normal text-slate-500">
                          {r.originOrDestination}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(r)}
                          className="text-left font-medium text-slate-900 hover:text-blue-700 line-clamp-2"
                        >
                          {r.subject}
                        </button>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            r.type === 'masuk' ? 'text-blue-800' : 'text-slate-700'
                          }`}
                        >
                          {r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
                        </span>
                      </td>
                      <td className="max-w-[190px] px-4 py-3 align-top">
                        <span className="font-mono text-[11px] font-semibold text-slate-900">
                          {r.classificationCode}
                        </span>
                        <p className="mt-0.5 truncate text-[11px] text-slate-600">
                          {classNameLabel}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                        <div>Surat: {formatIndonesianDate(r.letterDate)}</div>
                        <div className="mt-0.5 text-slate-500">
                          Arsip: {formatIndonesianDate(r.archivedAt || r.updatedAt)}
                        </div>
                      </td>
                      <td className="max-w-[180px] px-4 py-3 align-top text-slate-700">
                        <p className="truncate font-medium text-slate-800">
                          {r.storageLocation || 'Rak Arsip Utama'}
                        </p>
                        {r.storageCode && (
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                            {r.storageCode}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1">
                          <span
                            className={`inline-block font-semibold ${
                              r.archiveStatus === 'Dimusnahkan'
                                ? 'text-red-700'
                                : r.archiveStatus === 'Diperbaiki'
                                  ? 'text-blue-700'
                                  : r.archiveStatus === 'Inaktif'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                            }`}
                          >
                            {r.archiveStatus}
                          </span>
                          <div>
                            <WorkflowBadge status={r.workflowStatus} />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px] tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {r.retentionStartYear}–{r.retentionEndYear}
                        </div>
                        <div className="mt-0.5 font-sans text-[10px] text-slate-500">
                          Nasib: {r.finalFate}
                        </div>
                        {nearingEnd && (
                          <div className="mt-0.5 font-sans text-[10px] font-semibold text-amber-700">
                            {r.retentionEndYear <= CURRENT_ARCHIVE_YEAR
                              ? 'Jatuh tempo retensi'
                              : 'Mendekati akhir retensi'}
                          </div>
                        )}
                        {r.proposedDestructionDate && (
                          <div className="mt-0.5 font-sans text-[10px] text-amber-800">
                            Usulan: {formatIndonesianDate(r.proposedDestructionDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(r)}
                            title="Lihat Detail Arsip"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </button>
                          {showManageArchive && (
                            <button
                              type="button"
                              onClick={() => onOpenRetention(r)}
                              title="Kelola Klasifikasi, Penyimpanan & Retensi"
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              {viewMode === 'archivist_retention' ? 'Retensi' : 'Kelola'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={r.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3 align-top text-center font-mono text-[11px] text-slate-500 tabular-nums">
                      {rowNum}
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {r.letterNumber}
                      <div className="mt-0.5 text-[10px] font-normal text-slate-500">
                        Klas. {r.classificationCode} · {r.urgency}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                      {formatIndonesianDate(r.letterDate)}
                    </td>
                    <td className="max-w-xs px-4 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(r)}
                        className="text-left font-medium text-slate-900 hover:text-blue-700 line-clamp-2"
                      >
                        {r.subject}
                      </button>
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          r.type === 'masuk' ? 'text-blue-800' : 'text-slate-700'
                        }`}
                      >
                        {r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
                      </span>
                    </td>
                    <td className="max-w-[190px] px-4 py-3 align-top text-slate-700">
                      <p className="truncate font-medium text-slate-800">
                        {r.originOrDestination}
                      </p>
                      {r.disposedTo && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          Ke: {r.disposedTo}
                        </p>
                      )}
                    </td>
                    {viewMode === 'archivist_queue' && (
                      <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                        {formatIndonesianDate(r.forwardedToArchivistAt || r.updatedAt)}
                      </td>
                    )}
                    <td className="px-4 py-3 align-top">
                      <WorkflowBadge status={r.workflowStatus} />
                    </td>
                    <td className="px-5 py-3 align-top text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(r)}
                          title="Lihat Detail Surat"
                          className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap inline-flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {viewMode === 'archivist_queue' ? 'Lihat Detail' : 'Detail'}
                        </button>

                        {showEdit && (
                          <button
                            type="button"
                            onClick={() => onEditLetter(r)}
                            title="Edit Surat"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                          >
                            <PenSquare className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {showSubmit && (
                          <button
                            type="button"
                            onClick={() => onSubmitToLeader(r)}
                            title="Kirim ke Pimpinan"
                            className="rounded-md bg-blue-700 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <Send className="h-3 w-3" />
                            Kirim
                          </button>
                        )}
                        {showDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteDraft(r)}
                            title="Hapus Draft"
                            className="rounded-md border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {showReview && (
                          <button
                            type="button"
                            onClick={() => onOpenReview(r)}
                            title="Periksa & Persetujuan Pimpinan"
                            className="rounded-md border border-blue-700 bg-white px-2 py-1.5 text-[11px] font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Periksa
                          </button>
                        )}
                        {showDispose && (
                          <button
                            type="button"
                            onClick={() => onOpenDisposition(r)}
                            title="Buat Disposisi"
                            className="rounded-md bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <Send className="h-3 w-3" />
                            Disposisi
                          </button>
                        )}

                        {showHandle && (
                          <button
                            type="button"
                            onClick={() => onOpenHandlerAction(r)}
                            title="Tindak Lanjut Disposisi"
                            className="rounded-md bg-blue-700 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            Proses
                          </button>
                        )}

                        {showManageArchive && (
                          <button
                            type="button"
                            onClick={() => onOpenRetention(r)}
                            title="Proses Pengarsipan, Klasifikasi & Penyimpanan"
                            className="rounded-md bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            {viewMode === 'archivist_queue'
                              ? 'Proses Pengarsipan'
                              : 'Kelola Arsip'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={colSpanCount} className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Tidak ada data surat yang sesuai dengan filter atau pencarian.
                  </p>
                  {showCreateButton && canRoleCreateLetter(currentRole) && onCreateNew && (
                    <button
                      type="button"
                      onClick={() => onCreateNew('masuk')}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Buat Surat Pertama
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <div className="font-mono text-[11px] tabular-nums">
          Menampilkan{' '}
          <span className="font-semibold text-slate-900">
            {totalItems === 0 ? 0 : pageSize <= 0 ? 1 : (safePage - 1) * pageSize + 1}–
            {totalItems === 0
              ? 0
              : pageSize <= 0
                ? totalItems
                : Math.min(totalItems, safePage * pageSize)}
          </span>{' '}
          dari <span className="font-semibold text-slate-900">{totalItems}</span> surat
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Baris:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>Semua</option>
            </select>
          </div>
          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                Sebelumnya
              </button>
              <span className="px-1.5 font-mono text-[11px] tabular-nums text-slate-700">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                Berikutnya
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
