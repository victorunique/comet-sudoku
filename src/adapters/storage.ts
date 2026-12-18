import { parseLevelRecord, parsePreferences } from '../domain/schema.js';
import type { LevelId, LevelRecordV1, PreferencesV1 } from '../domain/types.js';
import type { LevelCommitChange } from '../application/types.js';

export interface BootResult {
  records: Map<LevelId, LevelRecordV1>;
  prefs: PreferencesV1;
  corruptIds: LevelId[];
  futureIds: LevelId[];
}

export type CommitResult =
  | { kind: 'ok'; record: LevelRecordV1 }
  | { kind: 'conflict' }
  | { kind: 'unavailable'; reason: string };

export interface StorageAdapter {
  boot(visibleIds: readonly LevelId[]): Promise<BootResult>;
  readLevel(id: LevelId): Promise<LevelRecordV1 | null>;
  commitLevel(change: LevelCommitChange, expectedRev: number): Promise<CommitResult>;
  savePrefs(patch: Partial<Pick<PreferencesV1, 'theme' | 'tutorialSeen'>>): Promise<void>;
  close(): void;
}

const DEFAULT_PREFS: PreferencesV1 = { schema: 1, theme: null, tutorialSeen: false };

function buildNextRecord(
  existing: LevelRecordV1 | null,
  change: LevelCommitChange,
  nextSeq: number
): LevelRecordV1 {
  const base = {
    schema: 1 as const,
    id: change.id,
    givens: change.givens,
    rev: (existing?.rev ?? 0) + 1,
    firstWinSeq: existing?.firstWinSeq ?? null,
    lastWinSeq: existing?.lastWinSeq ?? null
  };
  if (change.kind === 'win') {
    return { ...base, firstWinSeq: base.firstWinSeq ?? nextSeq, lastWinSeq: nextSeq, active: null };
  }
  if (change.kind === 'restart') {
    return { ...base, active: null };
  }
  return {
    ...base,
    active: { attemptId: change.attemptId, entries: change.entries, notes: [...change.notes], lastPlayedSeq: nextSeq }
  };
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly levels = new Map<LevelId, LevelRecordV1>();
  private prefs: PreferencesV1 = { ...DEFAULT_PREFS };
  private seq = 0;

  async boot(visibleIds: readonly LevelId[]): Promise<BootResult> {
    const records = new Map<LevelId, LevelRecordV1>();
    for (const id of visibleIds) {
      const rec = this.levels.get(id);
      if (rec) records.set(id, rec);
    }
    return { records, prefs: { ...this.prefs }, corruptIds: [], futureIds: [] };
  }

  async readLevel(id: LevelId): Promise<LevelRecordV1 | null> {
    return this.levels.get(id) ?? null;
  }

  async commitLevel(change: LevelCommitChange, expectedRev: number): Promise<CommitResult> {
    const existing = this.levels.get(change.id) ?? null;
    if ((existing?.rev ?? 0) !== expectedRev) return { kind: 'conflict' };
    this.seq++;
    const next = buildNextRecord(existing, change, this.seq);
    this.levels.set(change.id, next);
    return { kind: 'ok', record: next };
  }

  async savePrefs(patch: Partial<Pick<PreferencesV1, 'theme' | 'tutorialSeen'>>): Promise<void> {
    this.prefs = { ...this.prefs, ...patch };
  }

  close(): void {
    // no-op for in-memory storage
  }
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IDB request failed'));
  });
}

function openDatabase(dbName: string, onVersionChange?: () => void): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('levels')) db.createObjectStore('levels', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        onVersionChange?.();
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('IDB open failed'));
    req.onblocked = () => reject(new Error('IDB open blocked'));
  });
}

export class IndexedDbStorageAdapter implements StorageAdapter {
  private readonly dbName: string;
  private readonly onVersionChange: (() => void) | undefined;
  private db: IDBDatabase | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(dbName = 'comet-sudoku', onVersionChange?: () => void) {
    this.dbName = dbName;
    this.onVersionChange = onVersionChange;
  }

  private async ensureDb(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    this.db = await openDatabase(this.dbName, this.onVersionChange);
    return this.db;
  }

  async boot(visibleIds: readonly LevelId[]): Promise<BootResult> {
    const db = await this.ensureDb();
    const tx = db.transaction(['levels', 'meta'], 'readonly');
    const levelsStore = tx.objectStore('levels');
    const metaStore = tx.objectStore('meta');
    const records = new Map<LevelId, LevelRecordV1>();
    const corruptIds: LevelId[] = [];
    const futureIds: LevelId[] = [];

    const rawPrefs: unknown = await idbReq(metaStore.get('prefs'));
    const parsedPrefs = rawPrefs === undefined ? { kind: 'ok' as const, value: DEFAULT_PREFS } : parsePreferences(rawPrefs);
    const prefs = parsedPrefs.kind === 'ok' ? parsedPrefs.value : { ...DEFAULT_PREFS };

    for (const id of visibleIds) {
      const raw: unknown = await idbReq(levelsStore.get(id));
      if (raw === undefined) continue;
      const parsed = parseLevelRecord(raw);
      if (parsed.kind === 'ok') records.set(id, parsed.value);
      else if (parsed.kind === 'future') futureIds.push(id);
      else corruptIds.push(id);
    }
    return { records, prefs, corruptIds, futureIds };
  }

  async readLevel(id: LevelId): Promise<LevelRecordV1 | null> {
    const db = await this.ensureDb();
    const tx = db.transaction('levels', 'readonly');
    const raw: unknown = await idbReq(tx.objectStore('levels').get(id));
    if (raw === undefined) return null;
    const parsed = parseLevelRecord(raw);
    return parsed.kind === 'ok' ? parsed.value : null;
  }

  private writeWithNextSeq(
    levelsStore: IDBObjectStore,
    metaStore: IDBObjectStore,
    existing: LevelRecordV1 | null,
    change: LevelCommitChange,
    onDone: (rec: LevelRecordV1) => void
  ): void {
    const getSeq = metaStore.get('seq');
    getSeq.onsuccess = () => {
      const curSeq = typeof getSeq.result === 'number' && Number.isInteger(getSeq.result) ? getSeq.result : 0;
      const nextSeq = curSeq + 1;
      const nextRec = buildNextRecord(existing, change, nextSeq);
      levelsStore.put(nextRec);
      metaStore.put(nextSeq, 'seq');
      onDone(nextRec);
    };
  }

  private runSingleCommit(db: IDBDatabase, change: LevelCommitChange, expectedRev: number): Promise<CommitResult> {
    return new Promise<CommitResult>((resolve) => {
      const tx = db.transaction(['levels', 'meta'], 'readwrite');
      const levelsStore = tx.objectStore('levels');
      const metaStore = tx.objectStore('meta');
      let result: CommitResult = { kind: 'unavailable', reason: 'Transaction aborted' };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => resolve(result.kind === 'conflict' ? result : { kind: 'unavailable', reason: 'Transaction aborted' });
      tx.onerror = () => resolve({ kind: 'unavailable', reason: tx.error?.message ?? 'Transaction error' });

      const getRec = levelsStore.get(change.id);
      getRec.onsuccess = () => {
        const parsed = getRec.result === undefined ? null : parseLevelRecord(getRec.result);
        if (parsed && parsed.kind !== 'ok') {
          result = { kind: 'unavailable', reason: 'Corrupt or future record' };
          tx.abort();
          return;
        }
        const existing = parsed ? parsed.value : null;
        if ((existing?.rev ?? 0) !== expectedRev) {
          result = { kind: 'conflict' };
          tx.abort();
          return;
        }
        this.writeWithNextSeq(levelsStore, metaStore, existing, change, (rec) => {
          result = { kind: 'ok', record: rec };
        });
      };
    });
  }

  commitLevel(change: LevelCommitChange, expectedRev: number): Promise<CommitResult> {
    const task = this.queue.then(async (): Promise<CommitResult> => {
      try {
        const db = await this.ensureDb();
        return await this.runSingleCommit(db, change, expectedRev);
      } catch (err) {
        return { kind: 'unavailable', reason: err instanceof Error ? err.message : 'IDB error' };
      }
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  savePrefs(patch: Partial<Pick<PreferencesV1, 'theme' | 'tutorialSeen'>>): Promise<void> {
    const task = this.queue.then(async () => {
      const db = await this.ensureDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('meta', 'readwrite');
        const store = tx.objectStore('meta');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Prefs save failed'));
        const req = store.get('prefs');
        req.onsuccess = () => {
          const existing = req.result && typeof req.result === 'object' ? (req.result as Record<string, unknown>) : {};
          store.put({ ...DEFAULT_PREFS, ...existing, ...patch, schema: 1 }, 'prefs');
        };
      });
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  close(): void {
    this.db?.close();
    this.db = null;
  }
}
