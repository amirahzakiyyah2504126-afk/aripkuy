import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_REPORT_CONFIG,
  INITIAL_ARCHIVE_RECORDS,
  normalizeArchiveRecord,
} from '../data/seedArchives';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  ProcessStatus,
  ReportConfig,
  UserRole,
} from '../types/archive';

export const WORKSPACE_ID = 'arsiphub-main';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function mapDocToArchiveRecord(data: Record<string, unknown>, id: string): ArchiveRecord {
  return normalizeArchiveRecord({
    id,
    type: data.type === 'keluar' ? 'keluar' : 'masuk',
    letterNumber: String(data.letterNumber || ''),
    subject: String(data.subject || ''),
    originOrDestination: String(data.originOrDestination || ''),
    letterDate: String(data.letterDate || ''),
    receivedDate: String(data.receivedDate || data.letterDate || ''),
    classificationCode: String(data.classificationCode || '000'),
    urgency: (data.urgency as ArchiveRecord['urgency']) || 'Biasa',
    bodyText: String(data.bodyText || ''),
    attachmentName: data.attachmentName ? String(data.attachmentName) : undefined,
    attachmentDataUrl: data.attachmentDataUrl
      ? String(data.attachmentDataUrl)
      : undefined,
    disposedTo: String(data.disposedTo || ''),
    dispositionDate: String(data.dispositionDate || ''),
    processStatus:
      (data.processStatus as ProcessStatus) || 'Menunggu Disposisi',
    dispositionInstruction: String(data.dispositionInstruction || ''),
    retentionStartYear: Number(data.retentionStartYear || 2026),
    retentionEndYear: Number(data.retentionEndYear || 2031),
    finalFate: (data.finalFate as FinalFate) || 'Musnah',
    archiveStatus: (data.archiveStatus as ArchiveStatus) || 'Aktif',
    archivistNotes: String(data.archivistNotes || ''),
    destroyedAt: data.destroyedAt ? String(data.destroyedAt) : undefined,
    destructionMinutesNumber: data.destructionMinutesNumber
      ? String(data.destructionMinutesNumber)
      : undefined,
    createdBy: (data.createdBy as UserRole) || 'sekretaris1',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  });
}

function buildArchivePayload(
  record: ArchiveRecord,
  ownerUid: string,
  activeRole: UserRole
) {
  const safeId = sanitizeId(record.id);
  const startYear = Math.min(2200, Math.max(1900, Math.trunc(record.retentionStartYear)));
  const endYear = Math.min(
    2200,
    Math.max(startYear, Math.trunc(record.retentionEndYear))
  );

  const payload: Record<string, unknown> = {
    id: safeId,
    workspaceId: WORKSPACE_ID,
    type: record.type,
    letterNumber: record.letterNumber.trim().slice(0, 120),
    subject: record.subject.trim().slice(0, 300),
    originOrDestination: record.originOrDestination.trim().slice(0, 200),
    letterDate: record.letterDate.slice(0, 20),
    receivedDate: (record.receivedDate || record.letterDate).slice(0, 20),
    classificationCode: (record.classificationCode.trim() || '000').slice(0, 40),
    urgency: record.urgency,
    bodyText: (record.bodyText || '').slice(0, 10000),
    disposedTo: (record.disposedTo || '').slice(0, 120),
    dispositionDate: (record.dispositionDate || '').slice(0, 20),
    processStatus: record.processStatus,
    dispositionInstruction: (record.dispositionInstruction || '').slice(0, 2000),
    retentionStartYear: startYear,
    retentionEndYear: endYear,
    finalFate: record.finalFate,
    archiveStatus: record.archiveStatus,
    archivistNotes: (record.archivistNotes || '').slice(0, 2000),
    createdBy: record.createdBy,
    lastEditedByRole: activeRole,
    ownerUid,
  };

  if (record.attachmentName) {
    payload.attachmentName = record.attachmentName.slice(0, 255);
  }
  if (record.attachmentDataUrl && record.attachmentDataUrl.length <= 600000) {
    payload.attachmentDataUrl = record.attachmentDataUrl;
  }
  if (record.destroyedAt) {
    payload.destroyedAt = record.destroyedAt.slice(0, 20);
  }
  if (record.destructionMinutesNumber) {
    payload.destructionMinutesNumber = record.destructionMinutesNumber.slice(0, 100);
  }

  return payload;
}

export async function seedInitialArchivesIfEmpty(uid: string): Promise<boolean> {
  const archivesCol = collection(db, 'archives');
  try {
    const checkQuery = query(
      archivesCol,
      where('workspaceId', '==', WORKSPACE_ID),
      limit(1)
    );
    const snap = await getDocs(checkQuery);
    if (!snap.empty) {
      return false;
    }

    const chunkSize = 200;
    for (let i = 0; i < INITIAL_ARCHIVE_RECORDS.length; i += chunkSize) {
      const chunk = INITIAL_ARCHIVE_RECORDS.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const rec of chunk) {
        const payload = buildArchivePayload(rec, uid, rec.createdBy);
        const docRef = doc(db, 'archives', sanitizeId(rec.id));
        batch.set(docRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'archives');
  }
}

export function subscribeArchives(
  onData: (records: ArchiveRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'archives'),
    where('workspaceId', '==', WORKSPACE_ID)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDocToArchiveRecord(d.data() as Record<string, unknown>, d.id)
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'archives');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createArchiveInFirestore(
  record: ArchiveRecord,
  uid: string,
  activeRole: UserRole
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const docPath = `archives/${safeId}`;
  try {
    const payload = buildArchivePayload(record, uid, activeRole);
    await setDoc(doc(db, 'archives', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateArchiveInFirestore(
  record: ArchiveRecord,
  uid: string,
  activeRole: UserRole
): Promise<void> {
  const safeId = sanitizeId(record.id);
  const docPath = `archives/${safeId}`;
  try {
    const payload = buildArchivePayload(record, uid, activeRole);
    delete payload.id;
    delete payload.workspaceId;
    delete payload.ownerUid;
    delete payload.createdBy;
    await updateDoc(doc(db, 'archives', safeId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateDispositionInFirestore(
  id: string,
  updates: {
    disposedTo: string;
    dispositionDate: string;
    processStatus: ProcessStatus;
    dispositionInstruction: string;
  },
  activeRole: UserRole
): Promise<void> {
  const safeId = sanitizeId(id);
  const docPath = `archives/${safeId}`;
  try {
    await updateDoc(doc(db, 'archives', safeId), {
      disposedTo: updates.disposedTo.slice(0, 120),
      dispositionDate: updates.dispositionDate.slice(0, 20),
      processStatus: updates.processStatus,
      dispositionInstruction: updates.dispositionInstruction.slice(0, 2000),
      lastEditedByRole: activeRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateRetentionInFirestore(
  id: string,
  updates: {
    letterNumber: string;
    originOrDestination: string;
    subject: string;
    retentionStartYear: number;
    retentionEndYear: number;
    finalFate: FinalFate;
    archiveStatus: ArchiveStatus;
    archivistNotes: string;
    destroyedAt?: string;
    destructionMinutesNumber?: string;
  },
  activeRole: UserRole
): Promise<void> {
  const safeId = sanitizeId(id);
  const docPath = `archives/${safeId}`;
  const startYear = Math.min(2200, Math.max(1900, Math.trunc(updates.retentionStartYear)));
  const endYear = Math.min(2200, Math.max(startYear, Math.trunc(updates.retentionEndYear)));

  const payload: Record<string, unknown> = {
    letterNumber: updates.letterNumber.trim().slice(0, 120),
    originOrDestination: updates.originOrDestination.trim().slice(0, 200),
    subject: updates.subject.trim().slice(0, 300),
    retentionStartYear: startYear,
    retentionEndYear: endYear,
    finalFate: updates.finalFate,
    archiveStatus: updates.archiveStatus,
    archivistNotes: updates.archivistNotes.slice(0, 2000),
    lastEditedByRole: activeRole,
    updatedAt: serverTimestamp(),
  };

  if (updates.archiveStatus === 'Dimusnahkan') {
    payload.destroyedAt = (updates.destroyedAt || new Date().toISOString().slice(0, 10)).slice(0, 20);
    payload.destructionMinutesNumber = (
      updates.destructionMinutesNumber || 'BA-MUSNAH/001/XII/2026'
    ).slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'archives', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteArchiveInFirestore(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const docPath = `archives/${safeId}`;
  try {
    await deleteDoc(doc(db, 'archives', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function resetSeedArchivesInFirestore(
  uid: string,
  activeRole: UserRole
): Promise<void> {
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'archives'), where('workspaceId', '==', WORKSPACE_ID))
    );
    const existingMap = new Map<string, Record<string, unknown>>();
    for (const d of existingSnap.docs) {
      existingMap.set(d.id, d.data() as Record<string, unknown>);
    }

    const chunkSize = 200;
    for (let i = 0; i < INITIAL_ARCHIVE_RECORDS.length; i += chunkSize) {
      const chunk = INITIAL_ARCHIVE_RECORDS.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      let ops = 0;
      for (const rec of chunk) {
        const safeId = sanitizeId(rec.id);
        const existingData = existingMap.get(safeId);
        const docRef = doc(db, 'archives', safeId);

        if (!existingData) {
          const payload = buildArchivePayload(rec, uid, activeRole);
          batch.set(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          ops += 1;
        } else if (existingData.archiveStatus !== 'Dimusnahkan') {
          const payload = buildArchivePayload(rec, uid, activeRole);
          delete payload.id;
          delete payload.workspaceId;
          delete payload.ownerUid;
          delete payload.createdBy;
          batch.update(docRef, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
          ops += 1;
        }
      }
      if (ops > 0) {
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'archives');
  }
}

export function subscribeReportSettings(
  onData: (partial: Partial<ReportConfig>) => void,
  onError: (err: Error) => void
): () => void {
  const docRef = doc(db, 'settings', 'report_config');
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      onData({
        institutionName: String(d.institutionName || DEFAULT_REPORT_CONFIG.institutionName),
        unitName: String(d.unitName || DEFAULT_REPORT_CONFIG.unitName),
        institutionAddress: String(
          d.institutionAddress || DEFAULT_REPORT_CONFIG.institutionAddress
        ),
        city: String(d.city || DEFAULT_REPORT_CONFIG.city),
        reportNumber: String(d.reportNumber || DEFAULT_REPORT_CONFIG.reportNumber),
        leaderName: String(d.leaderName || DEFAULT_REPORT_CONFIG.leaderName),
        leaderNip: String(d.leaderNip || DEFAULT_REPORT_CONFIG.leaderNip),
        archivistName: String(d.archivistName || DEFAULT_REPORT_CONFIG.archivistName),
        archivistNip: String(d.archivistNip || DEFAULT_REPORT_CONFIG.archivistNip),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'settings/report_config');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveReportSettingsInFirestore(
  config: ReportConfig,
  uid: string
): Promise<void> {
  const path = 'settings/report_config';
  try {
    await setDoc(doc(db, 'settings', 'report_config'), {
      institutionName: config.institutionName.trim().slice(0, 200) || DEFAULT_REPORT_CONFIG.institutionName,
      unitName: config.unitName.trim().slice(0, 200) || DEFAULT_REPORT_CONFIG.unitName,
      institutionAddress:
        config.institutionAddress.trim().slice(0, 300) ||
        DEFAULT_REPORT_CONFIG.institutionAddress,
      city: config.city.trim().slice(0, 80) || DEFAULT_REPORT_CONFIG.city,
      reportNumber: config.reportNumber.trim().slice(0, 100) || DEFAULT_REPORT_CONFIG.reportNumber,
      leaderName: config.leaderName.trim().slice(0, 120) || DEFAULT_REPORT_CONFIG.leaderName,
      leaderNip: config.leaderNip.trim().slice(0, 60) || DEFAULT_REPORT_CONFIG.leaderNip,
      archivistName:
        config.archivistName.trim().slice(0, 120) || DEFAULT_REPORT_CONFIG.archivistName,
      archivistNip:
        config.archivistNip.trim().slice(0, 60) || DEFAULT_REPORT_CONFIG.archivistNip,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserRoleProfile(
  uid: string,
  activeRole: UserRole
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  try {
    const ref = doc(db, 'users', safeUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        activeRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        activeRole,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
