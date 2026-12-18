import { PackLoader } from '../adapters/pack-loader.js';
import { IndexedDbStorageAdapter, MemoryStorageAdapter, type StorageAdapter } from '../adapters/storage.js';
import { createInitialState, reduce } from './reducer.js';
import { parseHash, toHash } from './router.js';
import type { AppState, Command, Effect } from './types.js';
import type { Catalog, ProgressSummary } from '../domain/types.js';
import { BoardView } from '../ui/board-view.js';
import { computeLayout } from '../ui/layout.js';
import { renderHomeView } from '../ui/views/home-view.js';
import { renderLevelsView } from '../ui/views/levels-view.js';
import { renderActiveModal } from '../ui/views/modals-view.js';
import { PlayViewHost } from '../ui/views/play-view.js';

type FullState = AppState & { progress: ProgressSummary };

function detectSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function collectVisibleIds(catalog: Catalog): string[] {
  const ids: string[] = [];
  for (const p of catalog.packs) {
    for (const e of p.entries) ids.push(e.id);
  }
  return ids;
}

export class AppController {
  private state: FullState;
  private readonly mountEl: HTMLElement;
  private readonly packLoader: PackLoader;
  private storage: StorageAdapter;
  private readonly boardView: BoardView;
  private readonly playHost: PlayViewHost;
  private readonly modalSlot: HTMLDivElement;
  private readonly viewSlot: HTMLDivElement;
  private activeAbort: AbortController | null = null;
  private lastView: string = '';

  constructor(mountEl: HTMLElement, catalog: Catalog) {
    this.mountEl = mountEl;
    this.packLoader = new PackLoader();
    this.storage = new IndexedDbStorageAdapter('comet-sudoku', () => {
      this.dispatch({ type: 'STORAGE_VERSION_CHANGE' });
    });
    this.state = createInitialState(catalog, detectSystemTheme());
    this.boardView = new BoardView((c) => this.dispatch(c));
    this.playHost = new PlayViewHost(this.boardView);
    this.viewSlot = document.createElement('div');
    this.modalSlot = document.createElement('div');
    this.mountEl.replaceChildren(this.viewSlot, this.modalSlot);
    this.bindGlobalListeners();
  }

  private bindGlobalListeners(): void {
    window.addEventListener('hashchange', () => {
      if (this.state.bootStatus !== 'ready') return;
      const target = parseHash(window.location.hash);
      if (toHash(target) !== toHash(this.state.route)) {
        this.dispatch({ type: 'NAVIGATE', route: target });
      }
    });
    window.addEventListener('resize', () => this.render());
    window.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (this.state.modal === 'restart') this.dispatch({ type: 'RESTART_CANCEL' });
      else if (this.state.modal) this.dispatch({ type: 'CLOSE_MODAL' });
      else if (this.state.session.phase === 'won') this.dispatch({ type: 'NAVIGATE', route: { view: 'levels' } });
      else if (this.state.session.hint) this.dispatch({ type: 'HINT_DISMISS' });
    });
  }

  async start(): Promise<void> {
    this.applyTheme();
    this.render();
    const timer = window.setTimeout(() => {
      if (this.state.bootStatus === 'booting') this.dispatch({ type: 'STORAGE_BOOT_TIMEOUT' });
    }, 3000);
    try {
      const boot = await this.storage.boot(collectVisibleIds(this.state.catalog));
      window.clearTimeout(timer);
      this.dispatch({
        type: 'STORAGE_BOOT_OK',
        records: boot.records,
        prefs: boot.prefs,
        corruptIds: boot.corruptIds,
        futureIds: boot.futureIds
      });
    } catch {
      window.clearTimeout(timer);
      this.storage = new MemoryStorageAdapter();
      this.dispatch({ type: 'STORAGE_BOOT_TEMPORARY' });
    }
    const initialRoute = parseHash(window.location.hash);
    if (initialRoute.view !== 'home') {
      this.dispatch({ type: 'NAVIGATE', route: initialRoute });
    }
  }

  dispatch(cmd: Command): void {
    const res = reduce(this.state, cmd);
    this.state = res.state;
    this.applyTheme();
    this.render();
    for (const effect of res.effects) {
      void this.runEffect(effect);
    }
  }

  private applyTheme(): void {
    const theme = this.state.prefs.theme ?? this.state.systemTheme;
    document.documentElement.setAttribute('data-theme', theme);
  }

  private async runLoadPack(effect: Extract<Effect, { type: 'LOAD_PACK' }>): Promise<void> {
    this.activeAbort?.abort();
    const controller = new AbortController();
    this.activeAbort = controller;
    const res = await this.packLoader.load(effect.packRef, controller.signal);
    if (!res.ok) {
      if (res.kind !== 'aborted') {
        this.dispatch({ type: 'PACK_LOAD_ERROR', loadToken: effect.loadToken, message: res.message });
      }
      return;
    }
    const level = res.pack.levels.find((l) => l.id === effect.levelId);
    if (!level) {
      this.dispatch({ type: 'PACK_LOAD_ERROR', loadToken: effect.loadToken, message: 'Level missing in pack' });
      return;
    }
    this.dispatch({ type: 'PACK_LOADED', loadToken: effect.loadToken, level, difficulty: effect.difficulty });
  }

  private async runCommit(effect: Extract<Effect, { type: 'COMMIT_MOVE' | 'COMMIT_WIN' }>): Promise<void> {
    const isWin = effect.type === 'COMMIT_WIN';
    const res = await this.storage.commitLevel(effect.change, effect.expectedRev);
    if (res.kind === 'ok') {
      this.dispatch({
        type: 'STORAGE_COMMIT_OK',
        levelId: effect.change.id,
        attemptId: effect.change.attemptId,
        record: res.record,
        isWin
      });
    } else if (res.kind === 'conflict') {
      this.dispatch({ type: 'STORAGE_COMMIT_CONFLICT', levelId: effect.change.id });
    } else {
      this.dispatch({ type: 'STORAGE_COMMIT_TEMP', levelId: effect.change.id, isWin });
    }
  }

  private async runEffect(effect: Effect): Promise<void> {
    if (effect.type === 'SYNC_HASH') {
      const target = toHash(effect.route);
      if (window.location.hash !== target) window.location.hash = target;
      return;
    }
    if (effect.type === 'LOAD_PACK') {
      await this.runLoadPack(effect);
      return;
    }
    if (effect.type === 'COMMIT_MOVE' || effect.type === 'COMMIT_WIN') {
      await this.runCommit(effect);
      return;
    }
    if (effect.type === 'SAVE_PREFS') {
      await this.storage.savePrefs(effect.patch).catch(() => undefined);
    }
  }

  private handleReloadSaved(): void {
    const id = this.state.session.level?.id;
    if (!id) return;
    void this.storage.readLevel(id).then((record) => {
      this.dispatch({ type: 'CONFLICT_LOAD_SAVED', record });
    });
  }

  private render(): void {
    const layout = computeLayout(window.innerWidth, window.innerHeight);
    if (this.state.route.view === 'play') {
      if (this.lastView !== 'play') {
        this.viewSlot.replaceChildren(this.playHost.root);
        this.lastView = 'play';
      }
      this.playHost.render(this.state, (c) => this.dispatch(c), layout);
    } else if (this.state.route.view === 'levels') {
      this.lastView = 'levels';
      this.viewSlot.replaceChildren(renderLevelsView(this.state, (c) => this.dispatch(c)));
    } else {
      this.lastView = 'home';
      this.viewSlot.replaceChildren(renderHomeView(this.state, (c) => this.dispatch(c)));
    }

    const modal = renderActiveModal(this.state, (c) => this.dispatch(c), () => this.handleReloadSaved());
    if (modal) {
      this.modalSlot.replaceChildren(modal);
      const focusEl = modal.querySelector<HTMLElement>('[data-autofocus]');
      focusEl?.focus();
    } else {
      this.modalSlot.replaceChildren();
    }
  }
}
