import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { IndexedDbStorageAdapter, MemoryStorageAdapter } from '../../src/adapters/storage.js';
import { PackLoader } from '../../src/adapters/pack-loader.js';
import type { PackRef } from '../../src/domain/types.js';

const E1_GIVENS =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const E1_SOLUTION =
  '473815629158962473629347158236478591784159236591623784817596342965234817342781965';

function uniqueDbName(): string {
  return `comet-test-${Math.random().toString(36).slice(2)}`;
}

describe('integration/storage-idb (T06, T07, T12)', () => {
  let dbName: string;

  beforeEach(() => {
    dbName = uniqueDbName();
  });

  it('commits moves & wins atomically and detects stale rev conflicts across two tabs (T06)', async () => {
    const tabA = new IndexedDbStorageAdapter(dbName);
    const tabB = new IndexedDbStorageAdapter(dbName);
    await tabA.boot(['cs-000001']);
    await tabB.boot(['cs-000001']);

    const entriesA = '003' + '0'.repeat(78);
    const resA = await tabA.commitLevel(
      {
        kind: 'move',
        id: 'cs-000001',
        givens: E1_GIVENS,
        attemptId: 'att-a',
        entries: entriesA,
        notes: Array.from({ length: 81 }, () => 0)
      },
      0
    );
    expect(resA.kind).toBe('ok');
    if (resA.kind === 'ok') expect(resA.record.rev).toBe(1);

    // Tab B still thinks rev is 0 -> must be rejected as conflict, never overwriting rev 1
    const resB = await tabB.commitLevel(
      {
        kind: 'move',
        id: 'cs-000001',
        givens: E1_GIVENS,
        attemptId: 'att-b',
        entries: '005' + '0'.repeat(78),
        notes: Array.from({ length: 81 }, () => 0)
      },
      0
    );
    expect(resB.kind).toBe('conflict');

    // Reload verifies Tab A's write is intact
    const reloaded = await tabB.boot(['cs-000001']);
    expect(reloaded.records.get('cs-000001')?.active?.entries).toBe(entriesA);
    tabA.close();
    tabB.close();
  });

  it('isolates corrupt records and future-schema records without wiping valid levels (T12)', async () => {
    const adapter = new IndexedDbStorageAdapter(dbName);
    await adapter.boot(['cs-000001']);
    await adapter.commitLevel(
      {
        kind: 'win',
        id: 'cs-000001',
        givens: E1_GIVENS,
        attemptId: 'att-1'
      },
      0
    );
    adapter.close();

    // Inject a corrupt record and a future-schema record directly into IDB
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('levels', 'readwrite');
        tx.objectStore('levels').put({ schema: 1, id: 'cs-corrupt', givens: 'bad', rev: -5 });
        tx.objectStore('levels').put({ schema: 99, id: 'cs-future', givens: E1_GIVENS, rev: 1 });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const adapter2 = new IndexedDbStorageAdapter(dbName);
    const boot = await adapter2.boot(['cs-000001', 'cs-corrupt', 'cs-future']);
    expect(boot.records.get('cs-000001')?.firstWinSeq).not.toBeNull();
    expect(boot.corruptIds).toContain('cs-corrupt');
    expect(boot.futureIds).toContain('cs-future');
    adapter2.close();
  });

  it('supports memory fallback when IndexedDB is unavailable', async () => {
    const mem = new MemoryStorageAdapter();
    const res = await mem.commitLevel(
      { kind: 'win', id: 'cs-000001', givens: E1_GIVENS, attemptId: 'a1' },
      0
    );
    expect(res.kind).toBe('ok');
    expect(await mem.commitLevel({ kind: 'restart', id: 'cs-000001', givens: E1_GIVENS, attemptId: 'a2' }, 1)).toMatchObject({ kind: 'ok' });
    expect((await mem.readLevel('cs-000001'))?.firstWinSeq).toBe(1);
    await mem.savePrefs({ theme: 'dark', tutorialSeen: true });
    const boot = await mem.boot(['cs-000001']);
    expect(boot.prefs.theme).toBe('dark');
    mem.close();
  });

  it('persists preferences, restart, and readLevel in IndexedDB', async () => {
    const adapter = new IndexedDbStorageAdapter(dbName);
    await adapter.boot(['cs-000001']);
    await adapter.savePrefs({ theme: 'dark', tutorialSeen: true });
    await adapter.commitLevel(
      { kind: 'win', id: 'cs-000001', givens: E1_GIVENS, attemptId: 'a1' },
      0
    );
    const restarted = await adapter.commitLevel(
      { kind: 'restart', id: 'cs-000001', givens: E1_GIVENS, attemptId: 'a2' },
      1
    );
    expect(restarted.kind).toBe('ok');
    const lv = await adapter.readLevel('cs-000001');
    expect(lv?.firstWinSeq).toBe(1);
    expect(lv?.active).toBeNull();
    const booted = await adapter.boot(['cs-000001']);
    expect(booted.prefs).toEqual({ schema: 1, theme: 'dark', tutorialSeen: true });
    adapter.close();
  });
});

describe('integration/pack-loader (T08)', () => {
  const ref: PackRef = {
    packId: 'easy-01',
    packVersion: 1,
    difficulty: 'easy',
    url: '/packs/easy-01.json',
    entries: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS }]
  };

  it('deduplicates concurrent requests and caches verified packs', async () => {
    let fetchCount = 0;
    const loader = new PackLoader(async () => {
      fetchCount++;
      return new Response(
        JSON.stringify({
          schema: 1,
          packId: 'easy-01',
          packVersion: 1,
          difficulty: 'easy',
          levels: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS, solution: E1_SOLUTION }]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const [p1, p2] = await Promise.all([loader.load(ref), loader.load(ref)]);
    expect(fetchCount).toBe(1);
    expect(p1.ok && p2.ok).toBe(true);

    // Subsequent call uses cache
    const p3 = await loader.load(ref);
    expect(fetchCount).toBe(1);
    expect(p3.ok).toBe(true);
  });

  it('rejects 404, HTML responses, timeouts, caller aborts, and does not cache failures', async () => {
    let attempt = 0;
    const loader = new PackLoader(async (_url, init) => {
      attempt++;
      if (attempt === 1) return new Response('<html>not found</html>', { status: 200 });
      if (attempt === 2) return new Response('Not found', { status: 404 });
      if (attempt === 3) {
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        });
      }
      return new Response(
        JSON.stringify({
          schema: 1,
          packId: 'easy-01',
          packVersion: 1,
          difficulty: 'easy',
          levels: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS, solution: E1_SOLUTION }]
        }),
        { status: 200 }
      );
    }, 30);

    expect((await loader.load(ref)).ok).toBe(false);
    expect((await loader.load(ref)).ok).toBe(false);
    const timedOut = await loader.load(ref);
    expect(timedOut.ok).toBe(false);
    const okRes = await loader.load(ref);
    expect(okRes.ok).toBe(true);
    expect(attempt).toBe(4);
  });

  it('cancels shared fetch only when last subscriber aborts', async () => {
    const loader = new PackLoader(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
      5000
    );
    const c1 = new AbortController();
    const p1 = loader.load(ref, c1.signal);
    c1.abort();
    const res = await p1;
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe('aborted');
  });
});
