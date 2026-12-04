import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  History,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { ActivityHistoryView } from './components/ActivityHistoryView';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CorrespondenceTable } from './components/CorrespondenceTable';
import { DispositionModal } from './components/DispositionModal';
import { HandlerActionModal } from './components/HandlerActionModal';
import { LeaderReviewModal } from './components/LeaderReviewModal';
import { LetterDetailView } from './components/LetterDetailView';
import { LetterFormModal, SecretaryLetterPayload } from './components/LetterFormModal';
import { ReportExportCenter } from './components/ReportExportCenter';
import { RetentionDestructionModal } from './components/RetentionDestructionModal';
import { RoleAuthSession, RoleLoginScreen } from './components/RoleLoginScreen';
import { RoleDashboardView } from './components/RoleDashboardView';
import {
  CURRENT_ARCHIVE_YEAR,
  DEFAULT_REPORT_CONFIG,
  ROLE_OPTIONS,
  isReadyForDestruction,
} from './data/seedArchives';
import {
  AppNotification,
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  LetterType,
  LetterUrgency,
  ReportConfig,
  UserRole,
  WorkflowStatus,
} from './types/archive';
import { apiRequest } from './utils/apiClient';
import {
  NavSectionId,
  ROLE_NAV_MENUS,
  RoleMenuItem,
  canRoleAccessReports,
  canRoleCreateLetter,
  getDefaultSectionForRole,
  isSectionAllowedForRole,
} from './utils/rbac';
import {
  exportArchiveToExcel,
  formatIndonesianDate,
  generateAutomaticPdfReport,
} from './utils/reportGenerators';

const SECTION_ICONS: Record<NavSectionId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  buat_surat: FilePlus2,
  daftar_surat: Inbox,
  pemeriksaan: ShieldCheck,
  disposisi: Send,
  tugas_pengolah: ClipboardCheck,
  selesai_pengolah: CheckCheck,
  antrean_arsip: Inbox,
  kelola_arsip: Archive,
  retensi: CalendarClock,
  laporan: FileText,
  aktivitas: History,
};

const ALL_KNOWN_SECTIONS: ReadonlySet<string> = new Set<NavSectionId>([
  'dashboard',
  'buat_surat',
  'daftar_surat',
  'pemeriksaan',
  'disposisi',
  'tugas_pengolah',
  'selesai_pengolah',
  'antrean_arsip',
  'kelola_arsip',
  'retensi',
  'laporan',
  'aktivitas',
]);

function parseHashRoute(): { section?: NavSectionId; detailId?: string } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return {};
  if (raw.startsWith('detail/')) {
    const id = decodeURIComponent(raw.slice('detail/'.length));
    return id ? { detailId: id } : {};
  }
  if (ALL_KNOWN_SECTIONS.has(raw)) {
    return { section: raw as NavSectionId };
  }
  return {};
}

export default function App() {
  // Persistent Auth & Sync State
  const [roleSession, setRoleSession] = useState<RoleAuthSession | null>(null);
  const [bootChecking, setBootChecking] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);

  // Live Multi-Device Data
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [reportConfig, setReportConfig] = useState<ReportConfig>(DEFAULT_REPORT_CONFIG);

  // Navigation & Layout State
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [detailRecord, setDetailRecord] = useState<ArchiveRecord | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  // Role-Scoped Modals
  const [formOpen, setFormOpen] = useState(false);
  const [formInitialType, setFormInitialType] = useState<LetterType>('masuk');
  const [editingRecord, setEditingRecord] = useState<ArchiveRecord | null>(null);
  const [submitTarget, setSubmitTarget] = useState<ArchiveRecord | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ArchiveRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [reviewRecord, setReviewRecord] = useState<ArchiveRecord | null>(null);
  const [dispositionRecord, setDispositionRecord] = useState<ArchiveRecord | null>(null);
  const [handlerRecord, setHandlerRecord] = useState<ArchiveRecord | null>(null);
  const [retentionRecord, setRetentionRecord] = useState<ArchiveRecord | null>(null);
  const [retentionAction, setRetentionAction] = useState<'edit' | 'destroy'>('edit');
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  // Toast & Refs
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isRemoteSettingsUpdateRef = useRef(false);
  const settingsSyncTimerRef = useRef<number | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((msg: string) => setToastMessage(msg), []);

  // Close header dropdowns on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifDropdownOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Restore session from HttpOnly cookie on initial load (survives refresh/F5)
  useEffect(() => {
    let active = true;
    (async () => {
      const resp = await apiRequest<{
        authenticated: boolean;
        token?: string;
        roleId?: UserRole;
        label?: string;
        title?: string;
        accountName?: string;
        expiresAt?: number;
      }>('/api/auth/session');

      if (!active) return;
      if (
        resp.ok &&
        resp.data?.authenticated &&
        resp.data.token &&
        resp.data.roleId
      ) {
        setRoleSession({
          token: resp.data.token,
          roleId: resp.data.roleId,
          label: resp.data.label || resp.data.roleId,
          title: resp.data.title || '',
          accountName: resp.data.accountName || resp.data.roleId,
          expiresAt: resp.data.expiresAt,
        });
      }
      setBootChecking(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const fetchArchivesSnapshot = useCallback(
    async (token: string, showSpinner = false): Promise<ArchiveRecord[]> => {
      if (showSpinner) setSyncLoading(true);
      const resp = await apiRequest<{
        records: ArchiveRecord[];
        reportConfig?: ReportConfig;
        notifications?: AppNotification[];
      }>('/api/archives', { token });

      if (showSpinner) setSyncLoading(false);

      if (resp.status === 401) {
        setRoleSession(null);
        setSessionNotice('Sesi login Anda telah berakhir. Silakan masuk kembali.');
        return [];
      }
      if (!resp.ok || !resp.data) {
        if (resp.error) notify(resp.error);
        return [];
      }

      const nextRecords = Array.isArray(resp.data.records) ? resp.data.records : [];
      setRecords(nextRecords);
      if (Array.isArray(resp.data.notifications)) {
        setNotifications(resp.data.notifications);
      }
      if (resp.data.reportConfig) {
        isRemoteSettingsUpdateRef.current = true;
        setReportConfig((prev) => ({ ...prev, ...resp.data?.reportConfig }));
      }
      setDetailRecord((prev) =>
        prev ? nextRecords.find((item) => item.id === prev.id) || null : null
      );
      return nextRecords;
    },
    [notify]
  );

  // Real-time WebSocket connection + HTTP polling fallback + focus sync
  useEffect(() => {
    if (!roleSession) return;

    let isMounted = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let attempt = 0;

    void fetchArchivesSnapshot(roleSession.token, true);

    const startHttpPollingFallback = () => {
      if (pollTimer !== null || !isMounted) return;
      pollTimer = window.setInterval(() => {
        if (isMounted) {
          void fetchArchivesSnapshot(roleSession.token, false);
        }
      }, 6000);
    };

    const handleVisibilityOrFocus = () => {
      if (!isMounted || document.visibilityState === 'hidden') return;
      void fetchArchivesSnapshot(roleSession.token, false);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const connectWebSocket = () => {
      if (!isMounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(
        roleSession.token
      )}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        if (pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        if (attempt > 0 && isMounted) {
          void fetchArchivesSnapshot(roleSession.token, false);
        }
        attempt = 0;
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(String(event.data)) as {
            type: string;
            record?: ArchiveRecord;
            records?: ArchiveRecord[];
            id?: string;
            reportConfig?: ReportConfig;
            notification?: AppNotification;
          };

          if (msg.type === 'archive:created' && msg.record) {
            const incoming = msg.record;
            setRecords((prev) =>
              prev.some((item) => item.id === incoming.id) ? prev : [incoming, ...prev]
            );
          } else if (msg.type === 'archive:updated' && msg.record) {
            const updated = msg.record;
            setRecords((prev) =>
              prev.some((item) => item.id === updated.id)
                ? prev.map((item) => (item.id === updated.id ? updated : item))
                : [updated, ...prev]
            );
            setDetailRecord((prev) =>
              prev && prev.id === updated.id ? updated : prev
            );
          } else if (msg.type === 'archive:deleted' && msg.id) {
            const deletedId = msg.id;
            setRecords((prev) => prev.filter((item) => item.id !== deletedId));
            setDetailRecord((prev) => (prev && prev.id === deletedId ? null : prev));
          } else if (msg.type === 'archives:sync' && Array.isArray(msg.records)) {
            setRecords(msg.records);
          } else if (msg.type === 'settings:updated' && msg.reportConfig) {
            isRemoteSettingsUpdateRef.current = true;
            setReportConfig((prev) => ({ ...prev, ...msg.reportConfig }));
          } else if (msg.type === 'notification:created' && msg.notification) {
            const incomingNotif = msg.notification;
            setNotifications((prev) =>
              prev.some((n) => n.id === incomingNotif.id)
                ? prev
                : [incomingNotif, ...prev]
            );
            notify(`${incomingNotif.title} — ${incomingNotif.letterNumber}`);
          }
        } catch {
          // Ignore malformed message frames
        }
      };

      ws.onclose = (event) => {
        if (!isMounted) return;
        if (event.code === 4001) {
          setRoleSession(null);
          setSessionNotice('Sesi koneksi berakhir. Silakan masuk kembali.');
          return;
        }
        attempt += 1;
        // Always activate HTTP polling whenever WS drops so multi-tab/multi-device stays synced
        startHttpPollingFallback();
        const delayMs = Math.min(15000, 1500 * Math.pow(1.5, Math.min(attempt, 6)));
        reconnectTimer = window.setTimeout(connectWebSocket, delayMs);
      };
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (ws) ws.close();
    };
  }, [roleSession, fetchArchivesSnapshot, notify]);

  // Debounced sync of Kop & Pejabat settings (only for roles allowed to manage reports)
  useEffect(() => {
    if (!roleSession || !canRoleAccessReports(roleSession.roleId)) return;
    if (isRemoteSettingsUpdateRef.current) {
      isRemoteSettingsUpdateRef.current = false;
      return;
    }

    if (settingsSyncTimerRef.current) {
      window.clearTimeout(settingsSyncTimerRef.current);
    }

    settingsSyncTimerRef.current = window.setTimeout(() => {
      void apiRequest('/api/settings/report-config', {
        method: 'PUT',
        token: roleSession.token,
        body: reportConfig,
      });
    }, 600);

    return () => {
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
    };
  }, [
    reportConfig.institutionName,
    reportConfig.unitName,
    reportConfig.institutionAddress,
    reportConfig.city,
    reportConfig.reportNumber,
    reportConfig.leaderName,
    reportConfig.leaderNip,
    reportConfig.archivistName,
    reportConfig.archivistNip,
    roleSession,
  ]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const recordsRef = useRef<ArchiveRecord[]>(records);
  useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  // Strict Route / Hash Guard per Role (Skenario 6)
  useEffect(() => {
    if (!roleSession) return;
    const currentRole = roleSession.roleId;

    const applyHashRoute = () => {
      const parsed = parseHashRoute();
      const latestRecords = recordsRef.current;
      if (parsed.detailId) {
        const found = latestRecords.find((r) => r.id === parsed.detailId);
        if (found) {
          setDetailRecord(found);
          return;
        }
        if (latestRecords.length > 0) {
          window.location.hash = `#/${getDefaultSectionForRole(currentRole)}`;
          setDetailRecord(null);
          notify('Surat tidak ditemukan atau bukan kewenangan peran Anda.');
        }
        return;
      }

      if (parsed.section) {
        if (!isSectionAllowedForRole(currentRole, parsed.section)) {
          const fallback = getDefaultSectionForRole(currentRole);
          setActiveSection(fallback);
          setDetailRecord(null);
          window.location.hash = `#/${fallback}`;
          notify('Akses ditolak: menu tersebut bukan kewenangan peran Anda.');
          return;
        }
        setActiveSection(parsed.section);
        setDetailRecord(null);
      } else {
        const fallback = getDefaultSectionForRole(currentRole);
        setActiveSection((prev) =>
          isSectionAllowedForRole(currentRole, prev) ? prev : fallback
        );
      }
    };

    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);
    return () => window.removeEventListener('hashchange', applyHashRoute);
  }, [roleSession, notify]);

  // Resolve deep-linked #/detail/<id> once records arrive
  useEffect(() => {
    if (!roleSession || records.length === 0) return;
    const parsed = parseHashRoute();
    if (!parsed.detailId) return;
    const found = records.find((r) => r.id === parsed.detailId);
    if (found) {
      setDetailRecord((prev) => (prev?.id === found.id ? prev : found));
    } else {
      window.location.hash = `#/${getDefaultSectionForRole(roleSession.roleId)}`;
      setDetailRecord(null);
    }
  }, [roleSession, records]);

  const navigateTo = useCallback(
    (section: NavSectionId) => {
      if (!roleSession) return;
      if (!isSectionAllowedForRole(roleSession.roleId, section)) {
        notify('Akses ditolak: menu tersebut bukan kewenangan peran Anda.');
        return;
      }
      setDetailRecord(null);
      setActiveSection(section);
      setMobileMenuOpen(false);
      window.location.hash = `#/${section}`;
      if (section === 'buat_surat' && canRoleCreateLetter(roleSession.roleId)) {
        setEditingRecord(null);
        setFormInitialType('masuk');
        setFormOpen(true);
      }
    },
    [roleSession, notify]
  );

  const openDetailRecord = useCallback((record: ArchiveRecord) => {
    setDetailRecord(record);
    setNotifDropdownOpen(false);
    window.location.hash = `#/detail/${encodeURIComponent(record.id)}`;
  }, []);

  const closeDetailRecord = useCallback(() => {
    setDetailRecord(null);
    window.location.hash = `#/${activeSection}`;
  }, [activeSection]);

  // Mark notification read and open exact letter detail
  const handleReadNotification = async (notif: AppNotification) => {
    if (!roleSession) return;
    if (!notif.isRead) {
      const resp = await apiRequest<{ notifications?: AppNotification[] }>(
        '/api/notifications/read',
        {
          method: 'POST',
          token: roleSession.token,
          body: { id: notif.id },
        }
      );
      if (resp.ok && Array.isArray(resp.data?.notifications)) {
        setNotifications(resp.data.notifications);
      } else {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
      }
    }

    let linked = records.find((r) => r.id === notif.letterId);
    if (!linked) {
      const refreshed = await fetchArchivesSnapshot(roleSession.token, false);
      linked = refreshed.find((r) => r.id === notif.letterId);
    }

    if (linked) {
      if (
        roleSession.roleId === 'arsiparis1' &&
        (linked.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
          linked.workflowStatus === 'Selesai Diproses')
      ) {
        setActiveSection('antrean_arsip');
      }
      openDetailRecord(linked);
    } else {
      setNotifDropdownOpen(false);
      if (isSectionAllowedForRole(roleSession.roleId, 'antrean_arsip')) {
        navigateTo('antrean_arsip');
      }
      notify(`Surat ${notif.letterNumber} belum ditemukan pada daftar aktif.`);
    }
  };

  const handleMarkAllRead = async () => {
    if (!roleSession) return;
    const resp = await apiRequest<{ notifications?: AppNotification[] }>(
      '/api/notifications/read',
      {
        method: 'POST',
        token: roleSession.token,
        body: { markAll: true },
      }
    );
    if (resp.ok && Array.isArray(resp.data?.notifications)) {
      setNotifications(resp.data.notifications);
    } else {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    }
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      token: roleSession?.token,
    });
    setRoleSession(null);
    setRecords([]);
    setNotifications([]);
    setDetailRecord(null);
    setProfileDropdownOpen(false);
    setNotifDropdownOpen(false);
    setSessionNotice(null);
    window.location.hash = '';
  };

  // Badge counters for sidebar items
  const sectionCounters = useMemo((): Partial<Record<NavSectionId, number>> => {
    const waitingReview = records.filter(
      (r) =>
        r.workflowStatus === 'Menunggu Pemeriksaan Pimpinan' ||
        r.workflowStatus === 'Menunggu Disposisi'
    ).length;
    const draftsOrRev = records.filter(
      (r) => r.workflowStatus === 'Draft' || r.workflowStatus === 'Perlu Revisi'
    ).length;
    const pengolahTasks = records.filter(
      (r) =>
        r.workflowStatus === 'Menunggu Persetujuan Pengolah' ||
        r.workflowStatus === 'Sedang Diproses Pengolah'
    ).length;
    const arsipQueue = records.filter(
      (r) =>
        r.workflowStatus === 'Menunggu Pengelolaan Arsip' ||
        r.workflowStatus === 'Selesai Diproses'
    ).length;
    const arsipManaged = records.filter((r) =>
      [
        'Dalam Pengelolaan Arsip',
        'Dalam Masa Retensi',
        'Jadwal Usulan Pemusnahan',
        'Selesai Diarsipkan',
      ].includes(r.workflowStatus)
    ).length;
    const retensiCount = records.filter(
      (r) =>
        r.workflowStatus === 'Jadwal Usulan Pemusnahan' ||
        isReadyForDestruction(r) ||
        (r.archiveStatus !== 'Dimusnahkan' &&
          r.finalFate !== 'Permanen' &&
          r.retentionEndYear <= CURRENT_ARCHIVE_YEAR + 1 &&
          [
            'Dalam Pengelolaan Arsip',
            'Dalam Masa Retensi',
            'Selesai Diarsipkan',
          ].includes(r.workflowStatus))
    ).length;

    return {
      buat_surat: draftsOrRev,
      daftar_surat: records.length,
      pemeriksaan: waitingReview,
      disposisi: records.filter((r) => r.workflowStatus === 'Disetujui Pimpinan').length,
      tugas_pengolah: pengolahTasks,
      antrean_arsip: arsipQueue,
      kelola_arsip: arsipManaged,
      retensi: retensiCount,
    };
  }, [records]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  // Boot loading state (prevents flash of login screen during refresh)
  if (bootChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
          <span className="text-xs font-medium text-slate-700">
            Memulihkan sesi pengguna ArsipHub...
          </span>
        </div>
      </div>
    );
  }

  // Auth Gate
  if (!roleSession) {
    return (
      <RoleLoginScreen
        initialNotice={sessionNotice}
        onAuthenticated={(session) => {
          setSessionNotice(null);
          setRoleSession(session);
          setActiveSection('dashboard');
          window.location.hash = '#/dashboard';
          notify(`Masuk sebagai ${session.label} (${session.accountName}).`);
        }}
      />
    );
  }

  const currentRole = roleSession.roleId;
  const activeRoleObj =
    ROLE_OPTIONS.find((r) => r.id === currentRole) || ROLE_OPTIONS[0];
  const roleMenus = ROLE_NAV_MENUS[currentRole];

  const handleApiUnauthorized = () => {
    setRoleSession(null);
    setSessionNotice('Sesi login Anda berakhir. Silakan masuk kembali.');
  };

  // --- ROLE-SCOPED SERVER MUTATIONS ---
  const handleOpenCreateModal = (type: LetterType = 'masuk') => {
    if (!canRoleCreateLetter(currentRole)) {
      notify('Akses ditolak: hanya Sekretaris yang dapat membuat surat baru.');
      return;
    }
    setEditingRecord(null);
    setFormInitialType(type);
    setFormOpen(true);
  };

  const handleSubmitSecretaryLetter = async (
    payload: SecretaryLetterPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    const isEdit = Boolean(payload.id);
    const url = isEdit
      ? `/api/archives/${encodeURIComponent(payload.id!)}`
      : '/api/archives';
    const method = isEdit ? 'PUT' : 'POST';

    const resp = await apiRequest<{ record: ArchiveRecord }>(url, {
      method,
      token: roleSession.token,
      body: payload,
    });

    if (resp.status === 401) {
      handleApiUnauthorized();
      return { ok: false, error: resp.error };
    }
    if (!resp.ok || !resp.data?.record) {
      return { ok: false, error: resp.error || 'Gagal menyimpan surat.' };
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.some((item) => item.id === updated.id)
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev]
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify(
      payload.submitToLeader
        ? `Surat ${updated.letterNumber} disimpan & dikirim ke Pimpinan.`
        : `Draft surat ${updated.letterNumber} berhasil disimpan.`
    );
    return { ok: true };
  };

  const handleConfirmSubmitToLeader = async () => {
    if (!submitTarget || submitBusy) return;
    setSubmitBusy(true);
    const resp = await apiRequest<{ record: ArchiveRecord }>(
      `/api/archives/${encodeURIComponent(submitTarget.id)}/submit`,
      {
        method: 'POST',
        token: roleSession.token,
      }
    );
    setSubmitBusy(false);

    if (resp.status === 401) {
      setSubmitTarget(null);
      handleApiUnauthorized();
      return;
    }
    if (!resp.ok || !resp.data?.record) {
      notify(resp.error || 'Gagal mengirim surat ke Pimpinan.');
      return;
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    setSubmitTarget(null);
    notify(`Surat ${updated.letterNumber} berhasil dikirim ke Pimpinan untuk diperiksa.`);
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    const targetId = deleteTarget.id;
    const letterNum = deleteTarget.letterNumber;

    const resp = await apiRequest<{ ok: boolean }>(
      `/api/archives/${encodeURIComponent(targetId)}`,
      {
        method: 'DELETE',
        token: roleSession.token,
      }
    );
    setDeleteBusy(false);

    if (resp.status === 401) {
      setDeleteTarget(null);
      handleApiUnauthorized();
      return;
    }
    if (!resp.ok) {
      notify(resp.error || 'Gagal menghapus draft surat.');
      return;
    }

    setRecords((prev) => prev.filter((item) => item.id !== targetId));
    if (detailRecord?.id === targetId) {
      closeDetailRecord();
    }
    setDeleteTarget(null);
    notify(`Draft surat ${letterNum} berhasil dihapus.`);
  };

  const handleLeaderReview = async (
    id: string,
    payload: { decision: 'approve' | 'revise'; signerName: string; note: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const resp = await apiRequest<{ record: ArchiveRecord }>(
      `/api/archives/${encodeURIComponent(id)}/leader-review`,
      {
        method: 'POST',
        token: roleSession.token,
        body: payload,
      }
    );
    if (resp.status === 401) {
      handleApiUnauthorized();
      return { ok: false, error: resp.error };
    }
    if (!resp.ok || !resp.data?.record) {
      return { ok: false, error: resp.error || 'Gagal menyimpan hasil pemeriksaan.' };
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify(
      payload.decision === 'approve'
        ? `Surat ${updated.letterNumber} disetujui & ditandatangani digital.`
        : `Surat ${updated.letterNumber} dikembalikan ke Sekretaris untuk revisi.`
    );
    return { ok: true };
  };

  const handleSaveDisposition = async (
    id: string,
    payload: {
      disposedTo: string;
      dispositionDate: string;
      dispositionPriority: LetterUrgency;
      dispositionDeadline?: string;
      dispositionInstruction: string;
      signerName: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const resp = await apiRequest<{ record: ArchiveRecord }>(
      `/api/archives/${encodeURIComponent(id)}/dispose`,
      {
        method: 'POST',
        token: roleSession.token,
        body: payload,
      }
    );
    if (resp.status === 401) {
      handleApiUnauthorized();
      return { ok: false, error: resp.error };
    }
    if (!resp.ok || !resp.data?.record) {
      return { ok: false, error: resp.error || 'Gagal menerbitkan disposisi.' };
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify(`Disposisi surat ${updated.letterNumber} dikirim ke ${payload.disposedTo}.`);
    return { ok: true };
  };

  const handleHandlerAction = async (
    id: string,
    payload: { action: 'accept' | 'progress' | 'complete'; handlerNotes: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const resp = await apiRequest<{ record: ArchiveRecord }>(
      `/api/archives/${encodeURIComponent(id)}/handler-action`,
      {
        method: 'POST',
        token: roleSession.token,
        body: payload,
      }
    );
    if (resp.status === 401) {
      handleApiUnauthorized();
      return { ok: false, error: resp.error };
    }
    if (!resp.ok || !resp.data?.record) {
      return { ok: false, error: resp.error || 'Gagal memproses tindak lanjut.' };
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify(
      payload.action === 'complete'
        ? `Surat ${updated.letterNumber} selesai diproses & diteruskan ke Arsiparis.`
        : payload.action === 'accept'
          ? `Disposisi ${updated.letterNumber} disetujui & mulai diproses.`
          : `Progres tindak lanjut surat ${updated.letterNumber} diperbarui.`
    );
    return { ok: true };
  };

  const handleSaveRetention = async (
    id: string,
    payload: {
      classificationCode: string;
      classificationName: string;
      storageLocation: string;
      storageCode?: string;
      archivedAt: string;
      retentionStartYear: number;
      retentionEndYear: number;
      finalFate: FinalFate;
      archiveStatus: ArchiveStatus;
      proposedDestructionDate?: string;
      workflowAction: 'manage' | 'retention' | 'schedule_destruction' | 'finalize';
      archivistNotes: string;
      destroyedAt?: string;
      destructionMinutesNumber?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const resp = await apiRequest<{ record: ArchiveRecord }>(
      `/api/archives/${encodeURIComponent(id)}/archivist-manage`,
      {
        method: 'POST',
        token: roleSession.token,
        body: payload,
      }
    );
    if (resp.status === 401) {
      handleApiUnauthorized();
      return { ok: false, error: resp.error };
    }
    if (!resp.ok || !resp.data?.record) {
      return { ok: false, error: resp.error || 'Gagal menyimpan pengelolaan arsip.' };
    }

    const updated = resp.data.record;
    setRecords((prev) =>
      prev.some((item) => item.id === updated.id)
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev]
    );
    setDetailRecord((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify(
      payload.archiveStatus === 'Dimusnahkan'
        ? `Berita acara pemusnahan arsip ${updated.letterNumber} dicatat.`
        : payload.workflowAction === 'schedule_destruction'
          ? `Jadwal usulan pemusnahan arsip ${updated.letterNumber} ditetapkan.`
          : `Arsip ${updated.letterNumber} berhasil diklasifikasikan & disimpan ke Klasifikasi & Penyimpanan.`
    );
    return { ok: true };
  };

  // Filtered subsets for each role menu section
  const draftAndRevisionRecords = records.filter(
    (r) => r.workflowStatus === 'Draft' || r.workflowStatus === 'Perlu Revisi'
  );
  const leaderReviewRecords = records.filter((r) =>
    [
      'Menunggu Pemeriksaan Pimpinan',
      'Menunggu Disposisi',
      'Disetujui Pimpinan',
      'Perlu Revisi',
    ].includes(r.workflowStatus)
  );
  const pengolahActiveTasks = records.filter(
    (r) =>
      r.workflowStatus === 'Menunggu Persetujuan Pengolah' ||
      r.workflowStatus === 'Sedang Diproses Pengolah'
  );
  const pengolahCompletedTasks = records.filter((r) =>
    [
      'Selesai Diproses',
      'Menunggu Pengelolaan Arsip',
      'Dalam Pengelolaan Arsip',
      'Dalam Masa Retensi',
      'Jadwal Usulan Pemusnahan',
      'Selesai Diarsipkan',
    ].includes(r.workflowStatus)
  );
  const arsiparisQueueRecords = records
    .filter(
      (r) =>
        r.workflowStatus === 'Selesai Diproses' ||
        r.workflowStatus === 'Menunggu Pengelolaan Arsip'
    )
    .sort((a, b) =>
      (b.forwardedToArchivistAt || b.updatedAt).localeCompare(
        a.forwardedToArchivistAt || a.updatedAt
      )
    );
  const arsiparisManagedRecords = records
    .filter((r) =>
      [
        'Dalam Pengelolaan Arsip',
        'Dalam Masa Retensi',
        'Jadwal Usulan Pemusnahan',
        'Selesai Diarsipkan',
      ].includes(r.workflowStatus)
    )
    .sort((a, b) =>
      (b.archivedAt || b.updatedAt).localeCompare(a.archivedAt || a.updatedAt)
    );
  const arsiparisRetentionRecords = records
    .filter(
      (r) =>
        [
          'Dalam Pengelolaan Arsip',
          'Dalam Masa Retensi',
          'Jadwal Usulan Pemusnahan',
          'Selesai Diarsipkan',
        ].includes(r.workflowStatus) || isReadyForDestruction(r)
    )
    .sort((a, b) =>
      (b.updatedAt || b.archivedAt || '').localeCompare(
        a.updatedAt || a.archivedAt || ''
      )
    );

  const activeSectionMeta = roleMenus.find((m) => m.id === activeSection);
  const currentBreadcrumbTitle = detailRecord
    ? `Detail Surat · ${detailRecord.letterNumber}`
    : activeSectionMeta?.label || 'Dashboard';

  const groupedMenus: Array<{
    group: 'Utama' | 'Alur Kerja' | 'Pelaporan';
    items: RoleMenuItem[];
  }> = [
    { group: 'Utama' as const, items: roleMenus.filter((m) => m.group === 'Utama') },
    { group: 'Alur Kerja' as const, items: roleMenus.filter((m) => m.group === 'Alur Kerja') },
    { group: 'Pelaporan' as const, items: roleMenus.filter((m) => m.group === 'Pelaporan') },
  ].filter((g) => g.items.length > 0);

  const commonTableCallbacks = {
    currentRole,
    onOpenDetail: openDetailRecord,
    onEditLetter: (r: ArchiveRecord) => {
      setEditingRecord(r);
      setFormInitialType(r.type);
      setFormOpen(true);
    },
    onSubmitToLeader: (r: ArchiveRecord) => setSubmitTarget(r),
    onDeleteDraft: (r: ArchiveRecord) => setDeleteTarget(r),
    onOpenReview: (r: ArchiveRecord) => setReviewRecord(r),
    onOpenDisposition: (r: ArchiveRecord) => setDispositionRecord(r),
    onOpenHandlerAction: (r: ArchiveRecord) => setHandlerRecord(r),
    onOpenRetention: (r: ArchiveRecord) => {
      setRetentionAction('edit');
      setRetentionRecord(r);
    },
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">
        {/* Desktop Collapsible Sidebar (Erise-inspired clean structure) */}
        <aside
          className={`no-print hidden shrink-0 flex-col justify-between border-r border-slate-200 bg-white transition-all duration-200 lg:flex ${
            sidebarCollapsed ? 'w-[76px]' : 'w-64'
          }`}
        >
          <div>
            {/* Brand Header */}
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4.5 w-4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M4 6a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z" />
                    <path d="M8 12h8M8 16h5" />
                  </svg>
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold tracking-tight text-slate-900">
                      ArsipHub
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {activeRoleObj.label}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Grouped Role Navigation */}
            <nav className="space-y-4 p-3">
              {groupedMenus.map((grp) => (
                <div key={grp.group}>
                  {!sidebarCollapsed && (
                    <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      {grp.group}
                    </p>
                  )}
                  <div className="space-y-1">
                    {grp.items.map((item) => {
                      const Icon = SECTION_ICONS[item.id];
                      const isActive = !detailRecord && activeSection === item.id;
                      const count = sectionCounters[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={sidebarCollapsed ? item.label : undefined}
                          onClick={() => navigateTo(item.id)}
                          className={`flex w-full items-center ${
                            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                          } rounded-lg py-2.5 text-left text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            {!sidebarCollapsed && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {!sidebarCollapsed && typeof count === 'number' && count > 0 && (
                            <span
                              className={`ml-2 font-mono text-[11px] tabular-nums ${
                                isActive ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>

          {/* Bottom Account Summary & Logout */}
          <div className="border-t border-slate-200 p-3">
            {!sidebarCollapsed ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {activeRoleObj.label}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  {activeRoleObj.accountName}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setChangePasswordOpen(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <KeyRound className="h-3 w-3" />
                    Sandi
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                  >
                    <LogOut className="h-3 w-3" />
                    Keluar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                title="Keluar"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center rounded-lg border border-red-200 bg-white p-2.5 text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-72 flex-col justify-between bg-white p-4 shadow-xl">
              <div>
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-base font-bold text-slate-900">ArsipHub</span>
                    <p className="text-[11px] text-slate-500">{activeRoleObj.label}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    aria-label="Tutup menu"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="mt-3 space-y-4">
                  {groupedMenus.map((grp) => (
                    <div key={grp.group}>
                      <p className="mb-1 px-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        {grp.group}
                      </p>
                      <div className="space-y-1">
                        {grp.items.map((item) => {
                          const Icon = SECTION_ICONS[item.id];
                          const isActive = !detailRecord && activeSection === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => navigateTo(item.id)}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                                isActive
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{item.label}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>
              </div>

              <div className="border-t border-slate-200 pt-3 text-xs">
                <p className="font-semibold text-slate-900">
                  {activeRoleObj.label} ({activeRoleObj.accountName})
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setChangePasswordOpen(true);
                    }}
                    className="flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    Ubah Sandi
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex-1 rounded-md border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-700"
                  >
                    Keluar
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header Bar */}
          <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:inline-flex"
                aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-900 whitespace-nowrap">
                  ArsipHub
                </span>
                <span aria-hidden="true">/</span>
                <span className="truncate font-medium text-slate-700">
                  {currentBreadcrumbTitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {canRoleCreateLetter(currentRole) && (
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal('masuk')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Buat Surat Baru</span>
                  <span className="sm:hidden">Buat Surat</span>
                </button>
              )}

              {/* Real-Time Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifDropdownOpen((v) => !v);
                    setProfileDropdownOpen(false);
                  }}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  aria-label="Notifikasi real-time"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-md bg-blue-700 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </span>
                  )}
                </button>

                {notifDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                      <span className="text-xs font-semibold text-slate-900">
                        Notifikasi Peran ({unreadNotifCount} belum dibaca)
                      </span>
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAllRead()}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                        >
                          <Check className="h-3 w-3" />
                          Tandai semua dibaca
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.length > 0 ? (
                        notifications.slice(0, 20).map((notif) => (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => void handleReadNotification(notif)}
                            className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                              notif.isRead ? 'bg-white' : 'bg-blue-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900">
                                {notif.title}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
                                {formatIndonesianDate(notif.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">
                              {notif.message}
                            </p>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          Belum ada notifikasi baru untuk peran Anda.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen((v) => !v);
                    setNotifDropdownOpen(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <UserCircle2 className="h-4 w-4 text-slate-600" />
                  <span className="hidden sm:inline">{activeRoleObj.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
                    <div className="border-b border-slate-100 px-3.5 py-2.5">
                      <p className="text-xs font-semibold text-slate-900">
                        {activeRoleObj.label}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {activeRoleObj.accountName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        navigateTo('aktivitas');
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3.5 w-3.5 text-slate-500" />
                      Riwayat Aktivitas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        setChangePasswordOpen(true);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                      Ubah Kata Sandi
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Keluar dari Sesi
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main Workspace Container */}
          <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6">
            {syncLoading && records.length === 0 ? (
              <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
                <div className="flex items-center gap-3 text-xs font-medium text-slate-700">
                  <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
                  <span>Memuat data surat &amp; arsip sesuai peran...</span>
                </div>
              </div>
            ) : detailRecord ? (
              <LetterDetailView
                record={detailRecord}
                currentRole={currentRole}
                reportConfig={reportConfig}
                onBack={closeDetailRecord}
                onEditLetter={(r) => {
                  setEditingRecord(r);
                  setFormInitialType(r.type);
                  setFormOpen(true);
                }}
                onSubmitToLeader={(r) => setSubmitTarget(r)}
                onDeleteDraft={(r) => setDeleteTarget(r)}
                onOpenReview={(r) => setReviewRecord(r)}
                onOpenDisposition={(r) => setDispositionRecord(r)}
                onOpenHandlerAction={(r) => setHandlerRecord(r)}
                onOpenRetention={(r) => {
                  setRetentionAction('edit');
                  setRetentionRecord(r);
                }}
              />
            ) : (
              <>
                {activeSection === 'dashboard' && (
                  <RoleDashboardView
                    currentRole={currentRole}
                    records={records}
                    onNavigate={navigateTo}
                    onCreateNew={() => handleOpenCreateModal('masuk')}
                    onOpenDetail={openDetailRecord}
                    onOpenReview={(r) => setReviewRecord(r)}
                    onOpenDisposition={(r) => setDispositionRecord(r)}
                    onOpenHandlerAction={(r) => setHandlerRecord(r)}
                    onOpenRetention={(r) => {
                      setRetentionAction('edit');
                      setRetentionRecord(r);
                    }}
                  />
                )}

                {activeSection === 'buat_surat' && currentRole === 'sekretaris1' && (
                  <CorrespondenceTable
                    title="Pembuatan Surat, Draft & Perbaikan Revisi"
                    subtitle="Kelola surat berstatus Draft atau Perlu Revisi sebelum dikirim ke Pimpinan untuk diperiksa."
                    records={draftAndRevisionRecords}
                    allowedStatusOptions={['Draft', 'Perlu Revisi']}
                    showCreateButton
                    onCreateNew={handleOpenCreateModal}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'daftar_surat' && currentRole === 'sekretaris1' && (
                  <CorrespondenceTable
                    title="Daftar Surat & Pelacakan Status"
                    subtitle="Pantau seluruh surat masuk dan surat keluar yang Anda daftarkan beserta progres pemeriksaan hingga pengarsipan."
                    records={records}
                    showCreateButton
                    onCreateNew={handleOpenCreateModal}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'pemeriksaan' && currentRole === 'pimpinan1' && (
                  <CorrespondenceTable
                    title="Pemeriksaan & Persetujuan Surat (Pimpinan)"
                    subtitle="Tinjau naskah dan lampiran surat dari Sekretaris, bubuhkan tanda tangan digital atau kembalikan dengan catatan revisi."
                    records={leaderReviewRecords}
                    allowedStatusOptions={[
                      'Menunggu Pemeriksaan Pimpinan',
                      'Menunggu Disposisi',
                      'Disetujui Pimpinan',
                      'Perlu Revisi',
                    ]}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'disposisi' && currentRole === 'pimpinan1' && (
                  <CorrespondenceTable
                    title="Disposisi Surat & Pemantauan Tindak Lanjut"
                    subtitle="Terbitkan arahan disposisi ke Unit Pengolah dan pantau penyelesaian tindak lanjut."
                    records={records}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'tugas_pengolah' && currentRole === 'pengolah1' && (
                  <CorrespondenceTable
                    title="Tugas Disposisi Unit Pengolah"
                    subtitle="Setujui disposisi dari Pimpinan, catat progres tindak lanjut, dan teruskan ke Arsiparis setelah selesai."
                    records={pengolahActiveTasks}
                    allowedStatusOptions={[
                      'Menunggu Persetujuan Pengolah',
                      'Sedang Diproses Pengolah',
                    ]}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'selesai_pengolah' && currentRole === 'pengolah1' && (
                  <CorrespondenceTable
                    title="Riwayat Tugas Selesai & Diteruskan ke Arsip"
                    subtitle="Daftar disposisi yang telah selesai dikerjakan oleh Unit Pengolah."
                    records={pengolahCompletedTasks}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'antrean_arsip' && currentRole === 'arsiparis1' && (
                  <CorrespondenceTable
                    title="Antrean Pengarsipan dari Unit Pengolah"
                    subtitle="Surat yang baru diteruskan Unit Pengolah dan menunggu klasifikasi, lokasi penyimpanan, serta pengarsipan."
                    records={arsiparisQueueRecords}
                    viewMode="archivist_queue"
                    allowedStatusOptions={[
                      'Selesai Diproses',
                      'Menunggu Pengelolaan Arsip',
                    ]}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'kelola_arsip' && currentRole === 'arsiparis1' && (
                  <CorrespondenceTable
                    title="Klasifikasi, Penyimpanan & Daftar Arsip"
                    subtitle="Arsip yang telah diklasifikasikan dan tersimpan dalam sistem beserta kode lokasi dan jadwal retensinya."
                    records={arsiparisManagedRecords}
                    viewMode="archivist_storage"
                    allowedStatusOptions={[
                      'Dalam Pengelolaan Arsip',
                      'Dalam Masa Retensi',
                      'Jadwal Usulan Pemusnahan',
                      'Selesai Diarsipkan',
                    ]}
                    {...commonTableCallbacks}
                  />
                )}

                {activeSection === 'retensi' && currentRole === 'arsiparis1' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-900">
                          Jadwal Retensi Arsip &amp; Usulan Pemusnahan:
                        </span>{' '}
                        Penetapan tanggal usulan pemusnahan berfungsi sebagai penanda jadwal resmi dan tidak menghapus data arsip secara otomatis.
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const { filename } = generateAutomaticPdfReport(records, {
                              ...reportConfig,
                              scope: 'dimusnahkan',
                            });
                            notify(`Laporan penyusutan PDF diunduh: ${filename}`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          PDF Penyusutan
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const { filename } = exportArchiveToExcel(records, {
                              ...reportConfig,
                              scope: 'dimusnahkan',
                            });
                            notify(`Ekspor Excel penyusutan selesai: ${filename}`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Excel Penyusutan
                        </button>
                      </div>
                    </div>

                    <CorrespondenceTable
                      title="Daftar Retensi & Jadwal Usulan Pemusnahan"
                      subtitle="Kelola masa simpan aktif/inaktif, pengingat habis retensi, jadwal usulan pemusnahan, dan berita acara pemusnahan."
                      records={arsiparisRetentionRecords}
                      viewMode="archivist_retention"
                      allowedStatusOptions={[
                        'Dalam Pengelolaan Arsip',
                        'Dalam Masa Retensi',
                        'Jadwal Usulan Pemusnahan',
                        'Selesai Diarsipkan',
                      ]}
                      {...commonTableCallbacks}
                    />
                  </div>
                )}

                {activeSection === 'laporan' && canRoleAccessReports(currentRole) && (
                  <ReportExportCenter
                    records={records}
                    config={reportConfig}
                    onChangeConfig={setReportConfig}
                    onNotify={notify}
                    onOpenDetail={openDetailRecord}
                  />
                )}

                {activeSection === 'aktivitas' && (
                  <ActivityHistoryView
                    records={records}
                    currentRole={currentRole}
                    onOpenDetail={openDetailRecord}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Role-Scoped Modals */}
      <LetterFormModal
        isOpen={formOpen}
        initialType={formInitialType}
        editingRecord={editingRecord}
        onClose={() => {
          setFormOpen(false);
          setEditingRecord(null);
        }}
        onSubmit={handleSubmitSecretaryLetter}
      />

      <LeaderReviewModal
        record={reviewRecord}
        onClose={() => setReviewRecord(null)}
        onSubmitReview={handleLeaderReview}
      />

      <DispositionModal
        record={dispositionRecord}
        onClose={() => setDispositionRecord(null)}
        onSaveDisposition={handleSaveDisposition}
      />

      <HandlerActionModal
        record={handlerRecord}
        onClose={() => setHandlerRecord(null)}
        onSubmitAction={handleHandlerAction}
      />

      <RetentionDestructionModal
        record={retentionRecord}
        defaultAction={retentionAction}
        onClose={() => setRetentionRecord(null)}
        onSaveRetention={handleSaveRetention}
      />

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        currentRole={currentRole}
        authToken={roleSession.token}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={(msg) => notify(msg)}
      />

      {/* Submit to Pimpinan Confirmation Modal (Sekretaris only) */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Kirim Surat ke Pimpinan?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Surat{' '}
              <span className="font-mono font-semibold text-slate-900">
                {submitTarget.letterNumber}
              </span>{' '}
              ({submitTarget.subject}) akan dikirim ke antrean pemeriksaan Pimpinan. Status akan berubah menjadi{' '}
              <span className="font-semibold text-slate-900">
                Menunggu Pemeriksaan Pimpinan
              </span>
              .
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitBusy}
                onClick={() => setSubmitTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitBusy}
                onClick={() => void handleConfirmSubmitToLeader()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {submitBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {submitBusy ? 'Mengirim...' : 'Ya, Kirim ke Pimpinan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Draft Confirmation Modal (Sekretaris only) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Hapus Draft Surat?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Draft surat{' '}
              <span className="font-mono font-semibold text-slate-900">
                {deleteTarget.letterNumber}
              </span>{' '}
              ({deleteTarget.subject}) akan dihapus secara permanen dari daftar draft.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleConfirmDeleteDraft()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deleteBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {deleteBusy ? 'Menghapus...' : 'Hapus Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Toast */}
      {toastMessage && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg">
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
