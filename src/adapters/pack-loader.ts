import { parseRuntimePack, validatePackMatchesRef } from '../domain/schema.js';
import type { PackRef, RuntimePack } from '../domain/types.js';

export type PackLoadResult =
  | { ok: true; pack: RuntimePack }
  | { ok: false; kind: 'aborted' | 'timeout' | 'network' | 'invalid'; message: string };

interface InFlight {
  promise: Promise<PackLoadResult>;
  controller: AbortController;
  subscribers: number;
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT_MS = 8000;

export class PackLoader {
  private readonly cache = new Map<string, RuntimePack>();
  private readonly inFlight = new Map<string, InFlight>();
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;

  constructor(fetchFn: FetchFn = (i, init) => fetch(i, init), timeoutMs = DEFAULT_TIMEOUT_MS) {
    this.fetchFn = fetchFn;
    this.timeoutMs = timeoutMs;
  }

  private async fetchAndValidate(ref: PackRef, signal: AbortSignal): Promise<PackLoadResult> {
    const timer = setTimeout(() => {
      if (!signal.aborted) {
        const entry = this.inFlight.get(ref.url);
        entry?.controller.abort('timeout');
      }
    }, this.timeoutMs);
    try {
      const resp = await this.fetchFn(ref.url, { signal, headers: { Accept: 'application/json' } });
      if (!resp.ok) return { ok: false, kind: 'network', message: `HTTP ${resp.status}` };
      const raw: unknown = await resp.json();
      const parsed = parseRuntimePack(raw);
      if (!parsed.ok || !validatePackMatchesRef(parsed.value, ref)) {
        return { ok: false, kind: 'invalid', message: 'Pack validation failed' };
      }
      this.cache.set(ref.url, parsed.value);
      return { ok: true, pack: parsed.value };
    } catch (err) {
      if (signal.aborted) {
        const isTimeout = signal.reason === 'timeout';
        return { ok: false, kind: isTimeout ? 'timeout' : 'aborted', message: isTimeout ? 'Timeout' : 'Aborted' };
      }
      return { ok: false, kind: 'network', message: err instanceof Error ? err.message : 'Fetch error' };
    } finally {
      clearTimeout(timer);
      this.inFlight.delete(ref.url);
    }
  }

  async load(ref: PackRef, callerSignal?: AbortSignal): Promise<PackLoadResult> {
    const cached = this.cache.get(ref.url);
    if (cached) return { ok: true, pack: cached };
    let entry = this.inFlight.get(ref.url);
    if (!entry) {
      const controller = new AbortController();
      entry = { promise: this.fetchAndValidate(ref, controller.signal), controller, subscribers: 0 };
      this.inFlight.set(ref.url, entry);
    }
    entry.subscribers++;
    const onAbort = (): void => {
      if (!entry) return;
      entry.subscribers--;
      if (entry.subscribers <= 0) entry.controller.abort('cancelled');
    };
    callerSignal?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await entry.promise;
      return callerSignal?.aborted ? { ok: false, kind: 'aborted', message: 'Aborted' } : res;
    } finally {
      callerSignal?.removeEventListener('abort', onAbort);
    }
  }
}
