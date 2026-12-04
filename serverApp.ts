import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_REPORT_CONFIG,
  INITIAL_ARCHIVE_RECORDS,
  deriveProcessStatusFromWorkflow,
  normalizeArchiveRecord,
  resolveClassificationName,
} from './src/data/seedArchives.ts';
import type {
  ActivityLogEntry,
  AppNotification,
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  LetterType,
  LetterUrgency,
  ReportConfig,
  ReportScope,
  UserRole,
  WorkflowStatus,
} from './src/types/archive.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type RoleId = UserRole;

export interface RoleCredentialRecord {
  roleId: RoleId;
  label: string;
  title: string;
  aliases: string[];
  salt: string;
  passwordHash: string;
}

export interface SessionPayload {
  roleId: RoleId;
  accountName: string;
  label: string;
  exp: number;
}

export interface PersistentArchiveStore {
  records: ArchiveRecord[];
  reportConfig: ReportConfig;
  notifications: AppNotification[];
  rolePasswords?: Partial<Record<RoleId, { salt: string; passwordHash: string }>>;
}

interface AuthenticatedRequest extends Request {
  roleSession?: SessionPayload;
  authSource?: 'bearer' | 'cookie';
}

const SESSION_COOKIE_NAME = 'arsiphub_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const VALID_LETTER_TYPES: ReadonlyArray<LetterType> = ['masuk', 'keluar'];
const VALID_URGENCY: ReadonlyArray<LetterUrgency> = ['Biasa', 'Penting', 'Segera', 'Rahasia'];
const VALID_ARCHIVE_STATUS: ReadonlyArray<ArchiveStatus> = [
  'Aktif',
  'Inaktif',
  'Diperbaiki',
  'Dimusnahkan',
];
const VALID_FINAL_FATE: ReadonlyArray<FinalFate> = ['Musnah', 'Permanen', 'Dinilai Kembali'];
const VALID_REPORT_SCOPE: ReadonlyArray<ReportScope> = [
  'semua',
  'masuk',
  'keluar',
  'disposisi',
  'dimusnahkan',
];

const PENGOLAH_VISIBLE_STATUSES: ReadonlySet<WorkflowStatus> = new Set([
  'Menunggu Persetujuan Pengolah',
  'Sedang Diproses Pengolah',
  'Selesai Diproses',
  'Menunggu Pengelolaan Arsip',
  'Dalam Pengelolaan Arsip',
  'Dalam Masa Retensi',
  'Jadwal Usulan Pemusnahan',
  'Selesai Diarsipkan',
]);

const ARSIPARIS_VISIBLE_STATUSES: ReadonlySet<WorkflowStatus> = new Set([
  'Selesai Diproses',
  'Menunggu Pengelolaan Arsip',
  'Dalam Pengelolaan Arsip',
  'Dalam Masa Retensi',
  'Jadwal Usulan Pemusnahan',
  'Selesai Diarsipkan',
]);

export function canRoleViewRecord(roleId: RoleId, record: ArchiveRecord): boolean {
  if (roleId === 'sekretaris1') return true;
  if (roleId === 'pimpinan1') return record.workflowStatus !== 'Draft';
  if (roleId === 'pengolah1') return PENGOLAH_VISIBLE_STATUSES.has(record.workflowStatus);
  if (roleId === 'arsiparis1') return ARSIPARIS_VISIBLE_STATUSES.has(record.workflowStatus);
  return false;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'arsiphub-data')
  : path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'arsiphub-store.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

function resolveSessionSecret(): string {
  if (process.env.ARSIPHUB_SESSION_SECRET?.trim()) {
    return process.env.ARSIPHUB_SESSION_SECRET.trim();
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const stored = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordHash(password: string, salt: string, storedHex: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const fwdProto = req.headers['x-forwarded-proto'];
  if (typeof fwdProto === 'string') {
    return fwdProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function createInitialRoleStore(
  persistedPasswords?: PersistentArchiveStore['rolePasswords']
): Map<RoleId, RoleCredentialRecord> {
  const initialPasscode = process.env.ARSIPHUB_ROLE_PASSCODE?.trim() || '123';
  const definitions: Array<{
    roleId: RoleId;
    label: string;
    title: string;
    aliases: string[];
  }> = [
    {
      roleId: 'sekretaris1',
      label: 'Sekretaris',
      title: 'Pembuatan, Registrasi & Pengiriman Surat',
      aliases: ['sekretaris', 'sekertaris', 'sekretaris1', 'sekertaris1'],
    },
    {
      roleId: 'pengolah1',
      label: 'Unit Pengolah',
      title: 'Pelaksanaan & Penyelesaian Disposisi',
      aliases: ['pengolah', 'pengelolah', 'pengolah1', 'pengelolah1'],
    },
    {
      roleId: 'pimpinan1',
      label: 'Pimpinan',
      title: 'Pemeriksaan, Tanda Tangan Digital & Disposisi',
      aliases: ['pimpinan', 'pimpinan1'],
    },
    {
      roleId: 'arsiparis1',
      label: 'Arsiparis',
      title: 'Klasifikasi, Retensi & Usulan Pemusnahan Arsip',
      aliases: ['arsiparis', 'arsiparis1'],
    },
  ];

  const store = new Map<RoleId, RoleCredentialRecord>();
  for (const def of definitions) {
    const persisted = persistedPasswords?.[def.roleId];
    if (persisted?.salt && persisted?.passwordHash) {
      store.set(def.roleId, {
        ...def,
        salt: persisted.salt,
        passwordHash: persisted.passwordHash,
      });
    } else {
      const salt = crypto.randomBytes(16).toString('hex');
      store.set(def.roleId, {
        ...def,
        salt,
        passwordHash: hashPassword(initialPasscode, salt),
      });
    }
  }
  return store;
}

function saveArchiveStoreToDisk(store: PersistentArchiveStore): boolean {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempPath = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tempPath, STORE_FILE);
    return true;
  } catch (err) {
    console.error('Tidak dapat menulis store arsip ke disk:', err);
    return false;
  }
}

function loadOrInitializeArchiveStore(): PersistentArchiveStore {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistentArchiveStore>;
      if (Array.isArray(parsed.records) && parsed.records.length > 0) {
        const storedCfg = parsed.reportConfig;
        const hasLegacyPersonalDefaults =
          storedCfg &&
          (storedCfg.leaderName === 'Drs. Hendra Wijaya, M.Si.' ||
            storedCfg.archivistName === 'Amirah Zakiyyah, S.AP.');

        let migratedAny = false;
        const normalizedRecords = parsed.records.map((rec) => {
          if (!rec.workflowStatus || !Array.isArray(rec.activityHistory) || rec.activityHistory.length === 0) {
            migratedAny = true;
          }
          return normalizeArchiveRecord(rec);
        });

        const store: PersistentArchiveStore = {
          records: normalizedRecords,
          reportConfig: hasLegacyPersonalDefaults
            ? structuredClone(DEFAULT_REPORT_CONFIG)
            : {
                ...DEFAULT_REPORT_CONFIG,
                ...(storedCfg ?? {}),
              },
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          rolePasswords: parsed.rolePasswords,
        };

        if (migratedAny || !Array.isArray(parsed.notifications)) {
          saveArchiveStoreToDisk(store);
        }
        return store;
      }
    }
  } catch (err) {
    console.warn('Gagal membaca store arsip, menginisialisasi ulang 250 data awal:', err);
  }

  const initial: PersistentArchiveStore = {
    records: structuredClone(INITIAL_ARCHIVE_RECORDS),
    reportConfig: structuredClone(DEFAULT_REPORT_CONFIG),
    notifications: [],
  };
  saveArchiveStoreToDisk(initial);
  return initial;
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEnum<T extends string>(val: unknown, allowed: ReadonlyArray<T>): val is T {
  return typeof val === 'string' && (allowed as ReadonlyArray<string>).includes(val);
}

function buildActivityEntry(params: {
  letterId: string;
  letterNumber: string;
  actorName: string;
  actorRole: RoleId;
  action: string;
  fromStatus: WorkflowStatus | '-';
  toStatus: WorkflowStatus;
  note?: string;
}): ActivityLogEntry {
  return {
    id: `act-${crypto.randomUUID().slice(0, 12)}`,
    letterId: params.letterId,
    letterNumber: params.letterNumber,
    actorName: params.actorName,
    actorRole: params.actorRole,
    timestamp: new Date().toISOString(),
    action: params.action,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    note: params.note,
  };
}

function pushNotification(
  store: PersistentArchiveStore,
  params: {
    targetRole: RoleId;
    record: ArchiveRecord;
    title: string;
    message: string;
    actorLabel: string;
    actorRole: RoleId;
  }
): AppNotification {
  const notif: AppNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 12)}`,
    targetRole: params.targetRole,
    letterId: params.record.id,
    letterNumber: params.record.letterNumber,
    subject: params.record.subject,
    title: params.title,
    message: params.message,
    actorLabel: params.actorLabel,
    actorRole: params.actorRole,
    createdAt: new Date().toISOString(),
    isRead: false,
  };
  store.notifications = [notif, ...store.notifications].slice(0, 200);
  return notif;
}

function isAllowedAttachmentDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (val.length === 0 || val.length > 2_200_000) return false;
  return /^data:(application\/pdf|image\/(png|jpeg|jpg|webp));base64,/i.test(val);
}

function validateSecretaryCreatePayload(
  body: Record<string, unknown>,
  callerLabel: string
): { ok: true; record: ArchiveRecord } | { ok: false; error: string } {
  const id = sanitizeString(body.id, 80) || `ars-${crypto.randomUUID().slice(0, 12)}`;
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return { ok: false, error: 'Format ID surat tidak valid.' };
  }

  const type = body.type;
  if (!isValidEnum(type, VALID_LETTER_TYPES)) {
    return { ok: false, error: 'Jenis surat harus masuk atau keluar.' };
  }

  const letterNumber = sanitizeString(body.letterNumber, 120);
  const subject = sanitizeString(body.subject, 300);
  const originOrDestination = sanitizeString(body.originOrDestination, 200);
  const letterDate = sanitizeString(body.letterDate, 20);
  if (!letterNumber || !subject || !originOrDestination || !letterDate) {
    return {
      ok: false,
      error: 'Nomor surat, perihal, pengirim/penerima, dan tanggal surat wajib diisi.',
    };
  }

  const urgency = isValidEnum(body.urgency, VALID_URGENCY) ? body.urgency : 'Biasa';
  const submitToLeader = body.submitToLeader !== false;
  const workflowStatus: WorkflowStatus = submitToLeader
    ? 'Menunggu Pemeriksaan Pimpinan'
    : 'Draft';

  let attachmentDataUrl: string | undefined;
  if (body.attachmentDataUrl !== undefined && body.attachmentDataUrl !== null && body.attachmentDataUrl !== '') {
    if (!isAllowedAttachmentDataUrl(body.attachmentDataUrl)) {
      return {
        ok: false,
        error: 'Lampiran harus berupa PDF, JPG, PNG, atau WEBP dengan ukuran maksimal 1,5 MB.',
      };
    }
    attachmentDataUrl = body.attachmentDataUrl;
  }

  const nowIso = new Date().toISOString();
  const baseYear = Number(letterDate.slice(0, 4)) || new Date().getFullYear();

  const record: ArchiveRecord = {
    id,
    type,
    letterNumber,
    subject,
    originOrDestination,
    letterDate,
    receivedDate: sanitizeString(body.receivedDate, 20) || letterDate,
    classificationCode: sanitizeString(body.classificationCode, 40) || '005',
    urgency,
    bodyText: sanitizeString(body.bodyText, 8000),
    attachmentName: sanitizeString(body.attachmentName, 180) || undefined,
    attachmentDataUrl,
    workflowStatus,
    activityHistory: [
      buildActivityEntry({
        letterId: id,
        letterNumber,
        actorName: callerLabel,
        actorRole: 'sekretaris1',
        action: submitToLeader ? 'Buat & Kirim Surat ke Pimpinan' : 'Simpan Surat sebagai Draft',
        fromStatus: '-',
        toStatus: workflowStatus,
        note: submitToLeader
          ? 'Surat dibuat oleh Sekretaris dan dikirim untuk pemeriksaan Pimpinan.'
          : 'Surat disimpan sebagai draft oleh Sekretaris.',
      }),
    ],
    disposedTo: '',
    dispositionDate: '',
    dispositionPriority: urgency,
    processStatus: deriveProcessStatusFromWorkflow(workflowStatus),
    dispositionInstruction: '',
    retentionStartYear: baseYear,
    retentionEndYear: baseYear + 5,
    finalFate: 'Musnah',
    archiveStatus: 'Aktif',
    archivistNotes: 'Menunggu proses disposisi dan pengelolaan arsip.',
    createdBy: 'sekretaris1',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { ok: true, record };
}

export function createArsipHubApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const archiveStore = loadOrInitializeArchiveStore();
  const roleStore = createInitialRoleStore(archiveStore.rolePasswords);
  let broadcastRealtime: (
    payload: Record<string, unknown>,
    filterFn?: (roleId: RoleId) => boolean
  ) => void = () => {};

  const resolveRoleByUsername = (input: string): RoleCredentialRecord | null => {
    const normalized = input.trim().toLowerCase();
    if (!normalized) return null;
    for (const rec of roleStore.values()) {
      if (rec.aliases.includes(normalized)) {
        return rec;
      }
    }
    return null;
  };

  const signSessionToken = (payload: SessionPayload): string => {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  };

  const verifySessionToken = (token: string): SessionPayload | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as SessionPayload;
      if (!parsed.roleId || parsed.exp < Date.now()) return null;
      if (!roleStore.has(parsed.roleId)) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const extractBearerToken = (req: Request): string => {
    const authHeader = req.headers.authorization || '';
    return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  };

  const resolveRequestSession = (
    req: Request
  ): { session: SessionPayload; token: string; source: 'bearer' | 'cookie' } | null => {
    const bearer = extractBearerToken(req);
    if (bearer) {
      const parsed = verifySessionToken(bearer);
      if (parsed) return { session: parsed, token: bearer, source: 'bearer' };
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (cookieToken) {
      const parsed = verifySessionToken(cookieToken);
      if (parsed) return { session: parsed, token: cookieToken, source: 'cookie' };
    }
    return null;
  };

  const isCsrfSafeForCookieMutation = (req: Request): boolean => {
    if (req.headers['x-requested-with'] === 'ArsipHub') return true;
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    if (!origin || !host) return false;
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  };

  const requireRoleAuth = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    const resolved = resolveRequestSession(req);
    if (!resolved) {
      res.status(401).json({
        error: 'Sesi login Anda telah berakhir atau tidak valid. Silakan masuk kembali.',
      });
      return;
    }
    if (
      resolved.source === 'cookie' &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
      !isCsrfSafeForCookieMutation(req)
    ) {
      res.status(403).json({ error: 'Permintaan tidak valid untuk sesi cookie.' });
      return;
    }
    req.roleSession = resolved.session;
    req.authSource = resolved.source;
    next();
  };

  const requireAllowedRoles = (allowed: ReadonlyArray<RoleId>, actionDescription: string) => {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      const caller = req.roleSession?.roleId;
      if (!caller || !allowed.includes(caller)) {
        res.status(403).json({
          error: `Akses ditolak: peran Anda tidak memiliki kewenangan untuk ${actionDescription}.`,
        });
        return;
      }
      next();
    };
  };

  const persistOrFail = (res: Response): boolean => {
    const ok = saveArchiveStoreToDisk(archiveStore);
    if (!ok) {
      res.status(500).json({
        error: 'Gagal menyimpan data ke basis data server. Silakan coba kembali.',
      });
      return false;
    }
    return true;
  };

  const broadcastRecordChange = (
    eventType: 'archive:created' | 'archive:updated',
    record: ArchiveRecord
  ) => {
    broadcastRealtime({ type: eventType, record }, (roleId) =>
      canRoleViewRecord(roleId, record)
    );
  };

  const emitNotifications = (notifs: AppNotification[]) => {
    for (const notif of notifs) {
      broadcastRealtime({ type: 'notification:created', notification: notif }, (roleId) =>
        roleId === notif.targetRole
      );
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, totalRecords: archiveStore.records.length });
  });

  app.get('/api/auth/session', (req, res) => {
    const resolved = resolveRequestSession(req);
    if (!resolved) {
      res.json({ authenticated: false });
      return;
    }
    const record = roleStore.get(resolved.session.roleId);
    if (!record) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false });
      return;
    }
    // Slide session expiration smoothly when active
    const refreshedSession: SessionPayload = {
      roleId: record.roleId,
      accountName: record.roleId,
      label: record.label,
      exp: Date.now() + SESSION_TTL_MS,
    };
    const refreshedToken = signSessionToken(refreshedSession);
    setSessionCookie(req, res, refreshedToken);

    res.json({
      authenticated: true,
      token: refreshedToken,
      roleId: record.roleId,
      label: record.label,
      title: record.title,
      accountName: record.roleId,
      expiresAt: refreshedSession.exp,
    });
  });

  app.post('/api/auth/login-role', (req, res) => {
    const { accountName, password } = req.body ?? {};
    if (typeof accountName !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Nama akun dan kata sandi wajib diisi.' });
      return;
    }

    const record = resolveRoleByUsername(accountName);
    if (!record || !verifyPasswordHash(password, record.salt, record.passwordHash)) {
      res.status(401).json({
        error: 'Nama akun atau kata sandi peran tidak sesuai.',
      });
      return;
    }

    const session: SessionPayload = {
      roleId: record.roleId,
      accountName: record.roleId,
      label: record.label,
      exp: Date.now() + SESSION_TTL_MS,
    };
    const token = signSessionToken(session);
    setSessionCookie(req, res, token);

    res.json({
      token,
      roleId: record.roleId,
      label: record.label,
      title: record.title,
      accountName: record.roleId,
      expiresAt: session.exp,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-session', (req, res) => {
    const resolved = resolveRequestSession(req);
    if (!resolved) {
      res.status(401).json({ error: 'Sesi peran tidak valid atau sudah berakhir.' });
      return;
    }
    const record = roleStore.get(resolved.session.roleId);
    if (!record) {
      res.status(401).json({ error: 'Peran tidak ditemukan.' });
      return;
    }
    res.json({
      roleId: record.roleId,
      label: record.label,
      title: record.title,
      accountName: record.roleId,
      expiresAt: resolved.session.exp,
    });
  });

  app.post('/api/auth/change-password', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const session = req.roleSession!;
    const { targetRoleId, currentPassword, newPassword } = req.body ?? {};
    if (
      typeof targetRoleId !== 'string' ||
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string'
    ) {
      res.status(400).json({ error: 'Data perubahan sandi tidak lengkap.' });
      return;
    }

    if (targetRoleId !== session.roleId) {
      res.status(403).json({
        error: 'Anda hanya dapat mengubah kata sandi milik akun peran Anda sendiri.',
      });
      return;
    }

    if (newPassword.trim().length < 3 || newPassword.length > 64) {
      res.status(400).json({ error: 'Kata sandi baru minimal 3 karakter.' });
      return;
    }

    const targetRecord = roleStore.get(session.roleId);
    if (!targetRecord) {
      res.status(404).json({ error: 'Akun peran tidak ditemukan.' });
      return;
    }

    if (!verifyPasswordHash(currentPassword, targetRecord.salt, targetRecord.passwordHash)) {
      res.status(403).json({ error: 'Kata sandi Anda saat ini tidak sesuai.' });
      return;
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = hashPassword(newPassword, newSalt);
    targetRecord.salt = newSalt;
    targetRecord.passwordHash = newHash;
    roleStore.set(targetRecord.roleId, targetRecord);

    archiveStore.rolePasswords = {
      ...(archiveStore.rolePasswords ?? {}),
      [targetRecord.roleId]: { salt: newSalt, passwordHash: newHash },
    };
    if (!persistOrFail(res)) return;

    res.json({
      ok: true,
      roleId: targetRecord.roleId,
      message: `Kata sandi untuk akun ${targetRecord.roleId} berhasil diperbarui.`,
    });
  });

  // Read records filtered strictly for the caller's role
  app.get('/api/archives', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.roleSession!.roleId;
    const scopedRecords = archiveStore.records.filter((r) =>
      canRoleViewRecord(callerRole, r)
    );
    const scopedNotifications = archiveStore.notifications.filter(
      (n) => n.targetRole === callerRole
    );
    res.json({
      records: scopedRecords,
      reportConfig: archiveStore.reportConfig,
      notifications: scopedNotifications,
    });
  });

  // Notifications API
  app.get('/api/notifications', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.roleSession!.roleId;
    const notifications = archiveStore.notifications.filter(
      (n) => n.targetRole === callerRole
    );
    res.json({ notifications });
  });

  app.post('/api/notifications/read', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.roleSession!.roleId;
    const { id, markAll } = (req.body ?? {}) as { id?: string; markAll?: boolean };
    let changed = false;

    archiveStore.notifications = archiveStore.notifications.map((n) => {
      if (n.targetRole !== callerRole) return n;
      if (markAll || (typeof id === 'string' && n.id === id)) {
        if (!n.isRead) changed = true;
        return { ...n, isRead: true };
      }
      return n;
    });

    if (changed) {
      saveArchiveStoreToDisk(archiveStore);
    }
    res.json({
      ok: true,
      notifications: archiveStore.notifications.filter((n) => n.targetRole === callerRole),
    });
  });

  // SEKRETARIS ONLY: Create new letter (Draft or submitted to Pimpinan)
  app.post(
    '/api/archives',
    requireRoleAuth,
    requireAllowedRoles(['sekretaris1'], 'membuat atau mendaftarkan surat baru'),
    (req: AuthenticatedRequest, res) => {
      const callerLabel = req.roleSession!.label;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const validated = validateSecretaryCreatePayload(body, callerLabel);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const existing = archiveStore.records.find((r) => r.id === validated.record.id);
      if (existing) {
        res.status(200).json({ record: existing });
        return;
      }

      const prevRecords = archiveStore.records;
      const prevNotifs = archiveStore.notifications;
      archiveStore.records = [validated.record, ...archiveStore.records];

      const createdNotifs: AppNotification[] = [];
      if (validated.record.workflowStatus === 'Menunggu Pemeriksaan Pimpinan') {
        createdNotifs.push(
          pushNotification(archiveStore, {
            targetRole: 'pimpinan1',
            record: validated.record,
            title: 'Surat Baru Menunggu Pemeriksaan',
            message: `Sekretaris mengirim surat ${validated.record.letterNumber} (${validated.record.subject}).`,
            actorLabel: callerLabel,
            actorRole: 'sekretaris1',
          })
        );
      }

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:created', validated.record);
      emitNotifications(createdNotifs);
      res.status(201).json({ record: validated.record });
    }
  );

  // SEKRETARIS ONLY: Edit letter ONLY when status is Draft or Perlu Revisi
  app.put(
    '/api/archives/:id',
    requireRoleAuth,
    requireAllowedRoles(['sekretaris1'], 'mengedit data surat'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = archiveStore.records[idx];
      if (existing.workflowStatus !== 'Draft' && existing.workflowStatus !== 'Perlu Revisi') {
        res.status(403).json({
          error:
            'Surat yang sudah dikirim atau sedang diproses tidak dapat diedit bebas. Hanya surat Draft atau Perlu Revisi yang dapat diperbaiki Sekretaris.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const type =
        body.type !== undefined
          ? isValidEnum(body.type, VALID_LETTER_TYPES)
            ? body.type
            : null
          : existing.type;
      if (!type) {
        res.status(400).json({ error: 'Jenis surat tidak valid.' });
        return;
      }

      const letterNumber =
        body.letterNumber !== undefined
          ? sanitizeString(body.letterNumber, 120)
          : existing.letterNumber;
      const subject =
        body.subject !== undefined ? sanitizeString(body.subject, 300) : existing.subject;
      const originOrDestination =
        body.originOrDestination !== undefined
          ? sanitizeString(body.originOrDestination, 200)
          : existing.originOrDestination;
      const letterDate =
        body.letterDate !== undefined
          ? sanitizeString(body.letterDate, 20)
          : existing.letterDate;

      if (!letterNumber || !subject || !originOrDestination || !letterDate) {
        res.status(400).json({
          error: 'Nomor surat, perihal, pengirim/penerima, dan tanggal surat wajib diisi.',
        });
        return;
      }

      const urgency =
        body.urgency !== undefined
          ? isValidEnum(body.urgency, VALID_URGENCY)
            ? body.urgency
            : existing.urgency
          : existing.urgency;

      let attachmentDataUrl = existing.attachmentDataUrl;
      if (body.attachmentDataUrl !== undefined) {
        if (body.attachmentDataUrl === null || body.attachmentDataUrl === '') {
          attachmentDataUrl = undefined;
        } else if (isAllowedAttachmentDataUrl(body.attachmentDataUrl)) {
          attachmentDataUrl = body.attachmentDataUrl;
        } else {
          res.status(400).json({
            error: 'Format atau ukuran lampiran tidak valid (maksimal 1,5 MB).',
          });
          return;
        }
      }

      const submitToLeader = body.submitToLeader === true;
      const nextWorkflowStatus: WorkflowStatus = submitToLeader
        ? 'Menunggu Pemeriksaan Pimpinan'
        : existing.workflowStatus;

      const callerLabel = req.roleSession!.label;
      const actionLabel = submitToLeader
        ? existing.workflowStatus === 'Perlu Revisi'
          ? 'Perbaiki & Ajukan Ulang ke Pimpinan'
          : 'Kirim Surat ke Pimpinan'
        : 'Perbarui Draft / Revisi Surat';

      const nextRecord: ArchiveRecord = {
        ...existing,
        type,
        letterNumber,
        subject,
        originOrDestination,
        letterDate,
        receivedDate:
          body.receivedDate !== undefined
            ? sanitizeString(body.receivedDate, 20) || letterDate
            : existing.receivedDate,
        classificationCode:
          body.classificationCode !== undefined
            ? sanitizeString(body.classificationCode, 40) || existing.classificationCode
            : existing.classificationCode,
        urgency,
        bodyText:
          body.bodyText !== undefined
            ? sanitizeString(body.bodyText, 8000)
            : existing.bodyText,
        attachmentName:
          body.attachmentName !== undefined
            ? sanitizeString(body.attachmentName, 180) || undefined
            : existing.attachmentName,
        attachmentDataUrl,
        workflowStatus: nextWorkflowStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextWorkflowStatus),
        revisionNotes: submitToLeader ? undefined : existing.revisionNotes,
        updatedAt: new Date().toISOString(),
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber,
            actorName: callerLabel,
            actorRole: 'sekretaris1',
            action: actionLabel,
            fromStatus: existing.workflowStatus,
            toStatus: nextWorkflowStatus,
            note: submitToLeader
              ? 'Sekretaris mengirimkan surat untuk pemeriksaan Pimpinan.'
              : 'Perubahan data surat disimpan oleh Sekretaris.',
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;

      const createdNotifs: AppNotification[] = [];
      if (submitToLeader) {
        createdNotifs.push(
          pushNotification(archiveStore, {
            targetRole: 'pimpinan1',
            record: nextRecord,
            title:
              existing.workflowStatus === 'Perlu Revisi'
                ? 'Surat Hasil Revisi Diajukan Kembali'
                : 'Surat Baru Menunggu Pemeriksaan',
            message: `Sekretaris mengajukan surat ${nextRecord.letterNumber} (${nextRecord.subject}).`,
            actorLabel: callerLabel,
            actorRole: 'sekretaris1',
          })
        );
      }

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications(createdNotifs);
      res.json({ record: nextRecord });
    }
  );

  // SEKRETARIS ONLY: Submit Draft / Perlu Revisi to Pimpinan
  app.post(
    '/api/archives/:id/submit',
    requireRoleAuth,
    requireAllowedRoles(['sekretaris1'], 'mengirim surat ke Pimpinan'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }
      const existing = archiveStore.records[idx];
      if (existing.workflowStatus !== 'Draft' && existing.workflowStatus !== 'Perlu Revisi') {
        res.status(409).json({
          error: `Surat berstatus "${existing.workflowStatus}" tidak dapat diajukan ulang oleh Sekretaris.`,
        });
        return;
      }

      const callerLabel = req.roleSession!.label;
      const nextStatus: WorkflowStatus = 'Menunggu Pemeriksaan Pimpinan';
      const nextRecord: ArchiveRecord = {
        ...existing,
        workflowStatus: nextStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextStatus),
        revisionNotes: undefined,
        updatedAt: new Date().toISOString(),
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber: existing.letterNumber,
            actorName: callerLabel,
            actorRole: 'sekretaris1',
            action: 'Kirim Surat ke Pimpinan',
            fromStatus: existing.workflowStatus,
            toStatus: nextStatus,
            note: 'Diajukan oleh Sekretaris untuk pemeriksaan Pimpinan.',
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;
      const notif = pushNotification(archiveStore, {
        targetRole: 'pimpinan1',
        record: nextRecord,
        title: 'Surat Menunggu Pemeriksaan Pimpinan',
        message: `Sekretaris mengirimkan surat ${nextRecord.letterNumber} (${nextRecord.subject}).`,
        actorLabel: callerLabel,
        actorRole: 'sekretaris1',
      });

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications([notif]);
      res.json({ record: nextRecord });
    }
  );

  // SEKRETARIS ONLY: Delete Draft letter
  app.delete(
    '/api/archives/:id',
    requireRoleAuth,
    requireAllowedRoles(['sekretaris1'], 'menghapus draft surat'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }
      const existing = archiveStore.records[idx];
      if (existing.workflowStatus !== 'Draft') {
        res.status(403).json({
          error: 'Hanya surat berstatus Draft yang dapat dihapus. Surat aktif harus melalui prosedur arsip.',
        });
        return;
      }

      const prevRecords = [...archiveStore.records];
      archiveStore.records.splice(idx, 1);
      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        return;
      }
      broadcastRealtime({ type: 'archive:deleted', id: targetId });
      res.json({ ok: true, id: targetId });
    }
  );

  // PIMPINAN ONLY: Review (Approve + Digital Sign OR Return for Revision)
  app.post(
    '/api/archives/:id/leader-review',
    requireRoleAuth,
    requireAllowedRoles(['pimpinan1'], 'memeriksa, menyetujui, atau menolak surat'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }
      const existing = archiveStore.records[idx];
      if (
        existing.workflowStatus !== 'Menunggu Pemeriksaan Pimpinan' &&
        existing.workflowStatus !== 'Menunggu Disposisi'
      ) {
        res.status(409).json({
          error: `Surat berstatus "${existing.workflowStatus}" tidak berada pada tahap pemeriksaan Pimpinan.`,
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const decision = body.decision;
      const note = sanitizeString(body.note, 1000);
      const signerName = sanitizeString(body.signerName, 140) || 'Pimpinan Instansi';
      const callerLabel = req.roleSession!.label;
      const nowIso = new Date().toISOString();

      if (decision !== 'approve' && decision !== 'revise') {
        res.status(400).json({ error: 'Keputusan pemeriksaan harus approve atau revise.' });
        return;
      }

      if (decision === 'revise' && !note) {
        res.status(400).json({
          error: 'Catatan revisi wajib diisi saat mengembalikan surat ke Sekretaris.',
        });
        return;
      }

      const nextStatus: WorkflowStatus =
        decision === 'approve' ? 'Disetujui Pimpinan' : 'Perlu Revisi';

      const nextRecord: ArchiveRecord = {
        ...existing,
        workflowStatus: nextStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextStatus),
        revisionNotes: decision === 'revise' ? note : undefined,
        digitalSignature:
          decision === 'approve'
            ? {
                signerName,
                signerRole: 'pimpinan1',
                signedAt: nowIso,
                signatureId: `TTD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
                note: note || 'Disetujui dan ditandatangani secara digital oleh Pimpinan.',
              }
            : existing.digitalSignature,
        updatedAt: nowIso,
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber: existing.letterNumber,
            actorName: callerLabel,
            actorRole: 'pimpinan1',
            action:
              decision === 'approve'
                ? 'Setujui & Tanda Tangan Digital Pimpinan'
                : 'Kembalikan Surat untuk Revisi',
            fromStatus: existing.workflowStatus,
            toStatus: nextStatus,
            note:
              note ||
              (decision === 'approve'
                ? 'Surat diperiksa dan disetujui Pimpinan.'
                : 'Surat dikembalikan ke Sekretaris.'),
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;

      const notif = pushNotification(archiveStore, {
        targetRole: 'sekretaris1',
        record: nextRecord,
        title:
          decision === 'approve'
            ? 'Surat Disetujui & Ditandatangani Pimpinan'
            : 'Surat Dikembalikan untuk Revisi',
        message:
          decision === 'approve'
            ? `Pimpinan menyetujui dan menandatangani surat ${nextRecord.letterNumber}.`
            : `Pimpinan mengembalikan surat ${nextRecord.letterNumber}: ${note}`,
        actorLabel: callerLabel,
        actorRole: 'pimpinan1',
      });

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications([notif]);
      res.json({ record: nextRecord });
    }
  );

  // PIMPINAN ONLY: Create Disposition to Pengolah
  app.post(
    '/api/archives/:id/dispose',
    requireRoleAuth,
    requireAllowedRoles(['pimpinan1'], 'membuat disposisi surat ke Unit Pengolah'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = archiveStore.records[idx];
      const allowedFrom: ReadonlyArray<WorkflowStatus> = [
        'Menunggu Pemeriksaan Pimpinan',
        'Disetujui Pimpinan',
        'Menunggu Disposisi',
      ];
      if (!allowedFrom.includes(existing.workflowStatus)) {
        res.status(409).json({
          error: `Disposisi tidak dapat dibuat pada status "${existing.workflowStatus}".`,
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const disposedTo = sanitizeString(body.disposedTo, 160);
      const dispositionInstruction = sanitizeString(body.dispositionInstruction, 1000);
      const dispositionDate =
        sanitizeString(body.dispositionDate, 20) || new Date().toISOString().slice(0, 10);
      const dispositionPriority = isValidEnum(body.dispositionPriority, VALID_URGENCY)
        ? body.dispositionPriority
        : existing.urgency;
      const dispositionDeadline = sanitizeString(body.dispositionDeadline, 20) || undefined;
      const signerName = sanitizeString(body.signerName, 140) || 'Pimpinan Instansi';
      const signDigital = body.signDigital !== false;

      if (!disposedTo || !dispositionInstruction) {
        res.status(400).json({
          error: 'Tujuan disposisi dan instruksi pimpinan wajib diisi.',
        });
        return;
      }

      const callerLabel = req.roleSession!.label;
      const nowIso = new Date().toISOString();
      const nextStatus: WorkflowStatus = 'Menunggu Persetujuan Pengolah';

      const nextRecord: ArchiveRecord = {
        ...existing,
        workflowStatus: nextStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextStatus),
        disposedTo,
        dispositionDate,
        dispositionInstruction,
        dispositionPriority,
        dispositionDeadline,
        revisionNotes: undefined,
        digitalSignature:
          existing.digitalSignature ||
          (signDigital
            ? {
                signerName,
                signerRole: 'pimpinan1',
                signedAt: nowIso,
                signatureId: `TTD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
                note: 'Disahkan sekaligus saat penerbitan disposisi Pimpinan.',
              }
            : undefined),
        updatedAt: nowIso,
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber: existing.letterNumber,
            actorName: callerLabel,
            actorRole: 'pimpinan1',
            action: 'Terbitkan Disposisi ke Unit Pengolah',
            fromStatus: existing.workflowStatus,
            toStatus: nextStatus,
            note: `Kepada ${disposedTo} · Prioritas ${dispositionPriority}${
              dispositionDeadline ? ` · Batas ${dispositionDeadline}` : ''
            } — ${dispositionInstruction}`,
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;

      const notif = pushNotification(archiveStore, {
        targetRole: 'pengolah1',
        record: nextRecord,
        title: 'Disposisi Baru dari Pimpinan',
        message: `Surat ${nextRecord.letterNumber} didisposisikan ke ${disposedTo}: "${dispositionInstruction}"`,
        actorLabel: callerLabel,
        actorRole: 'pimpinan1',
      });

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications([notif]);
      res.json({ record: nextRecord });
    }
  );

  // PENGOLAH ONLY: Accept disposition, update follow-up progress, complete & forward to Arsiparis
  app.post(
    '/api/archives/:id/handler-action',
    requireRoleAuth,
    requireAllowedRoles(['pengolah1'], 'menyetujui atau menindaklanjuti disposisi'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = archiveStore.records[idx];
      const body = (req.body ?? {}) as Record<string, unknown>;
      const action = body.action;
      const handlerNotes = sanitizeString(body.handlerNotes, 1500);
      const callerLabel = req.roleSession!.label;
      const nowIso = new Date().toISOString();

      if (action !== 'accept' && action !== 'progress' && action !== 'complete') {
        res.status(400).json({ error: 'Tindakan pengolah tidak valid.' });
        return;
      }

      if (action === 'accept' && existing.workflowStatus !== 'Menunggu Persetujuan Pengolah') {
        res.status(409).json({
          error: `Disposisi tidak dalam status menunggu persetujuan Pengolah (${existing.workflowStatus}).`,
        });
        return;
      }

      if (
        (action === 'progress' || action === 'complete') &&
        existing.workflowStatus !== 'Menunggu Persetujuan Pengolah' &&
        existing.workflowStatus !== 'Sedang Diproses Pengolah'
      ) {
        res.status(409).json({
          error: `Surat berstatus "${existing.workflowStatus}" tidak dapat diproses oleh Unit Pengolah.`,
        });
        return;
      }

      if (action === 'complete' && !handlerNotes) {
        res.status(400).json({
          error: 'Catatan hasil tindak lanjut wajib diisi sebelum meneruskan ke Arsiparis.',
        });
        return;
      }

      const nextStatus: WorkflowStatus =
        action === 'complete' ? 'Menunggu Pengelolaan Arsip' : 'Sedang Diproses Pengolah';

      const actionTitle =
        action === 'accept'
          ? 'Setujui & Terima Disposisi'
          : action === 'progress'
            ? 'Perbarui Progres Tindak Lanjut'
            : 'Selesaikan Tugas & Teruskan ke Arsiparis';

      const nextRecord: ArchiveRecord = {
        ...existing,
        workflowStatus: nextStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextStatus),
        dispositionAcceptedAt: existing.dispositionAcceptedAt || nowIso,
        forwardedToArchivistAt:
          action === 'complete' ? nowIso : existing.forwardedToArchivistAt,
        handlerNotes: handlerNotes || existing.handlerNotes,
        updatedAt: nowIso,
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber: existing.letterNumber,
            actorName: callerLabel,
            actorRole: 'pengolah1',
            action: actionTitle,
            fromStatus: existing.workflowStatus,
            toStatus: nextStatus,
            note: handlerNotes || 'Disposisi disetujui dan sedang dikerjakan Unit Pengolah.',
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;

      const createdNotifs: AppNotification[] = [];
      if (action === 'complete') {
        createdNotifs.push(
          pushNotification(archiveStore, {
            targetRole: 'arsiparis1',
            record: nextRecord,
            title: 'Surat Selesai Diproses, Siap Pengelolaan Arsip',
            message: `Unit Pengolah menyelesaikan tindak lanjut surat ${nextRecord.letterNumber} dan meneruskannya ke Arsiparis.`,
            actorLabel: callerLabel,
            actorRole: 'pengolah1',
          }),
          pushNotification(archiveStore, {
            targetRole: 'pimpinan1',
            record: nextRecord,
            title: 'Tindak Lanjut Disposisi Selesai',
            message: `Unit Pengolah menyelesaikan disposisi surat ${nextRecord.letterNumber}.`,
            actorLabel: callerLabel,
            actorRole: 'pengolah1',
          })
        );
      } else if (action === 'accept') {
        createdNotifs.push(
          pushNotification(archiveStore, {
            targetRole: 'pimpinan1',
            record: nextRecord,
            title: 'Disposisi Disetujui Pengolah',
            message: `Unit Pengolah telah menerima dan mulai memproses surat ${nextRecord.letterNumber}.`,
            actorLabel: callerLabel,
            actorRole: 'pengolah1',
          })
        );
      }

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications(createdNotifs);
      res.json({ record: nextRecord });
    }
  );

  // ARSIPARIS ONLY: Manage classification, storage, retention schedule & destruction proposal schedule
  app.post(
    '/api/archives/:id/archivist-manage',
    requireRoleAuth,
    requireAllowedRoles(['arsiparis1'], 'mengelola klasifikasi, retensi, dan usulan pemusnahan arsip'),
    (req: AuthenticatedRequest, res) => {
      const targetId = sanitizeString(req.params.id, 80);
      const idx = archiveStore.records.findIndex((r) => r.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = archiveStore.records[idx];
      if (!ARSIPARIS_VISIBLE_STATUSES.has(existing.workflowStatus)) {
        res.status(409).json({
          error: `Surat berstatus "${existing.workflowStatus}" belum diteruskan oleh Unit Pengolah ke Arsiparis.`,
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const startYearNum = Number(body.retentionStartYear ?? existing.retentionStartYear);
      const endYearNum = Number(body.retentionEndYear ?? existing.retentionEndYear);
      if (
        !Number.isFinite(startYearNum) ||
        startYearNum < 1950 ||
        startYearNum > 2100 ||
        !Number.isFinite(endYearNum) ||
        endYearNum < startYearNum ||
        endYearNum > 2150
      ) {
        res.status(400).json({
          error: 'Rentang tahun retensi tidak valid (tahun berakhir harus >= tahun mulai).',
        });
        return;
      }

      const finalFate =
        body.finalFate !== undefined
          ? isValidEnum(body.finalFate, VALID_FINAL_FATE)
            ? body.finalFate
            : null
          : existing.finalFate;
      if (!finalFate) {
        res.status(400).json({ error: 'Nasib akhir arsip tidak valid.' });
        return;
      }

      const archiveStatus =
        body.archiveStatus !== undefined
          ? isValidEnum(body.archiveStatus, VALID_ARCHIVE_STATUS)
            ? body.archiveStatus
            : null
          : existing.archiveStatus;
      if (!archiveStatus) {
        res.status(400).json({ error: 'Status arsip tidak valid.' });
        return;
      }

      const workflowAction = sanitizeString(body.workflowAction, 40) || 'retention';
      const proposedDestructionDate =
        sanitizeString(body.proposedDestructionDate, 20) || existing.proposedDestructionDate;

      if (workflowAction === 'schedule_destruction' && !proposedDestructionDate) {
        res.status(400).json({
          error: 'Tanggal jadwal usulan pemusnahan wajib diisi.',
        });
        return;
      }

      const destroyedAt =
        archiveStatus === 'Dimusnahkan'
          ? sanitizeString(body.destroyedAt, 20) || new Date().toISOString().slice(0, 10)
          : existing.destroyedAt;
      const destructionMinutesNumber =
        archiveStatus === 'Dimusnahkan'
          ? sanitizeString(body.destructionMinutesNumber, 140)
          : existing.destructionMinutesNumber;

      if (archiveStatus === 'Dimusnahkan' && !destructionMinutesNumber) {
        res.status(400).json({
          error: 'Nomor Berita Acara Pemusnahan wajib diisi saat mengesahkan pemusnahan.',
        });
        return;
      }

      let nextStatus: WorkflowStatus = 'Dalam Masa Retensi';
      let actionLabel = 'Kelola Klasifikasi & Masa Retensi Arsip';
      if (workflowAction === 'manage') {
        nextStatus = 'Dalam Pengelolaan Arsip';
        actionLabel = 'Mulai Pengelolaan & Klasifikasi Arsip';
      } else if (workflowAction === 'schedule_destruction') {
        nextStatus = 'Jadwal Usulan Pemusnahan';
        actionLabel = 'Tetapkan Jadwal Usulan Pemusnahan';
      } else if (workflowAction === 'finalize' || archiveStatus === 'Dimusnahkan') {
        nextStatus = 'Selesai Diarsipkan';
        actionLabel =
          archiveStatus === 'Dimusnahkan'
            ? 'Catat Berita Acara Pemusnahan Arsip'
            : 'Selesaikan Pengarsipan';
      }

      const archivistNotes =
        body.archivistNotes !== undefined
          ? sanitizeString(body.archivistNotes, 1500)
          : existing.archivistNotes;

      const callerLabel = req.roleSession!.label;
      const nowIso = new Date().toISOString();

      const nextClassificationCode =
        body.classificationCode !== undefined
          ? sanitizeString(body.classificationCode, 40) || existing.classificationCode
          : existing.classificationCode;
      const nextClassificationName = resolveClassificationName(
        nextClassificationCode,
        body.classificationName !== undefined
          ? sanitizeString(body.classificationName, 160)
          : existing.classificationName
      );
      const nextArchivedAt =
        sanitizeString(body.archivedAt, 20) ||
        existing.archivedAt ||
        nowIso.slice(0, 10);
      const nextStorageLocation =
        body.storageLocation !== undefined
          ? sanitizeString(body.storageLocation, 160) || existing.storageLocation || 'Rak Arsip Utama'
          : existing.storageLocation || 'Rak Arsip Utama';
      const nextStorageCode =
        body.storageCode !== undefined
          ? sanitizeString(body.storageCode, 80) || undefined
          : existing.storageCode;

      const nextRecord: ArchiveRecord = {
        ...existing,
        classificationCode: nextClassificationCode,
        classificationName: nextClassificationName,
        storageLocation: nextStorageLocation,
        storageCode: nextStorageCode,
        archivedAt: nextArchivedAt,
        retentionStartYear: Math.trunc(startYearNum),
        retentionEndYear: Math.trunc(endYearNum),
        finalFate,
        archiveStatus,
        proposedDestructionDate,
        archivistNotes,
        destroyedAt,
        destructionMinutesNumber,
        workflowStatus: nextStatus,
        processStatus: deriveProcessStatusFromWorkflow(nextStatus),
        updatedAt: nowIso,
        activityHistory: [
          buildActivityEntry({
            letterId: existing.id,
            letterNumber: existing.letterNumber,
            actorName: callerLabel,
            actorRole: 'arsiparis1',
            action: actionLabel,
            fromStatus: existing.workflowStatus,
            toStatus: nextStatus,
            note:
              workflowAction === 'schedule_destruction'
                ? `Dijadwalkan usulan pemusnahan tgl ${proposedDestructionDate} (penanda jadwal, tidak dihapus otomatis). Lokasi: ${nextStorageLocation}. ${archivistNotes}`
                : `Klasifikasi ${nextClassificationCode} (${nextClassificationName}) · Lokasi: ${nextStorageLocation}${
                    nextStorageCode ? ` (${nextStorageCode})` : ''
                  } · Tgl Arsip: ${nextArchivedAt} · Status: ${archiveStatus} · Retensi ${Math.trunc(
                    startYearNum
                  )}–${Math.trunc(endYearNum)}. ${archivistNotes}`,
          }),
          ...existing.activityHistory,
        ],
      };

      const prevRecords = [...archiveStore.records];
      const prevNotifs = [...archiveStore.notifications];
      archiveStore.records[idx] = nextRecord;

      const createdNotifs: AppNotification[] = [];
      if (workflowAction === 'schedule_destruction' || archiveStatus === 'Dimusnahkan') {
        createdNotifs.push(
          pushNotification(archiveStore, {
            targetRole: 'pimpinan1',
            record: nextRecord,
            title:
              archiveStatus === 'Dimusnahkan'
                ? 'Berita Acara Pemusnahan Arsip Dicatat'
                : 'Jadwal Usulan Pemusnahan Arsip Dibuat',
            message:
              archiveStatus === 'Dimusnahkan'
                ? `Arsip ${nextRecord.letterNumber} dicatat musnah (${destructionMinutesNumber}).`
                : `Arsiparis menjadwalkan usulan pemusnahan arsip ${nextRecord.letterNumber} pada ${proposedDestructionDate}.`,
            actorLabel: callerLabel,
            actorRole: 'arsiparis1',
          })
        );
      }

      if (!persistOrFail(res)) {
        archiveStore.records = prevRecords;
        archiveStore.notifications = prevNotifs;
        return;
      }

      broadcastRecordChange('archive:updated', nextRecord);
      emitNotifications(createdNotifs);
      res.json({ record: nextRecord });
    }
  );

  // Report Kop & Pejabat settings (restricted to Sekretaris, Pimpinan, Arsiparis)
  app.put(
    '/api/settings/report-config',
    requireRoleAuth,
    requireAllowedRoles(['sekretaris1', 'pimpinan1', 'arsiparis1'], 'mengubah pengaturan kop laporan'),
    (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const prev = archiveStore.reportConfig;
      const next: ReportConfig = {
        scope: isValidEnum(body.scope, VALID_REPORT_SCOPE) ? body.scope : prev.scope,
        dateFrom:
          body.dateFrom !== undefined ? sanitizeString(body.dateFrom, 20) : prev.dateFrom,
        dateTo: body.dateTo !== undefined ? sanitizeString(body.dateTo, 20) : prev.dateTo,
        includeReadyToDestroyInDestroyedSection:
          typeof body.includeReadyToDestroyInDestroyedSection === 'boolean'
            ? body.includeReadyToDestroyInDestroyedSection
            : prev.includeReadyToDestroyInDestroyedSection,
        institutionName:
          body.institutionName !== undefined
            ? sanitizeString(body.institutionName, 200)
            : prev.institutionName,
        unitName:
          body.unitName !== undefined
            ? sanitizeString(body.unitName, 200)
            : prev.unitName,
        institutionAddress:
          body.institutionAddress !== undefined
            ? sanitizeString(body.institutionAddress, 250)
            : prev.institutionAddress,
        city: body.city !== undefined ? sanitizeString(body.city, 100) : prev.city,
        reportNumber:
          body.reportNumber !== undefined
            ? sanitizeString(body.reportNumber, 120)
            : prev.reportNumber,
        leaderName:
          body.leaderName !== undefined
            ? sanitizeString(body.leaderName, 140)
            : prev.leaderName,
        leaderNip:
          body.leaderNip !== undefined
            ? sanitizeString(body.leaderNip, 80)
            : prev.leaderNip,
        archivistName:
          body.archivistName !== undefined
            ? sanitizeString(body.archivistName, 140)
            : prev.archivistName,
        archivistNip:
          body.archivistNip !== undefined
            ? sanitizeString(body.archivistNip, 80)
            : prev.archivistNip,
      };

      const prevCfg = archiveStore.reportConfig;
      archiveStore.reportConfig = next;
      if (!persistOrFail(res)) {
        archiveStore.reportConfig = prevCfg;
        return;
      }
      broadcastRealtime({ type: 'settings:updated', reportConfig: next });
      res.json({ reportConfig: next });
    }
  );

  return {
    app,
    archiveStore,
    verifySessionToken,
    setBroadcaster(
      fn: (payload: Record<string, unknown>, filterFn?: (roleId: RoleId) => boolean) => void
    ) {
      broadcastRealtime = fn;
    },
  };
}
