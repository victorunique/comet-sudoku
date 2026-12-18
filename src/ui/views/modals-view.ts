import { COPY, difficultyLabel, levelTitle } from '../../copy/en-GB.js';
import type { AppState, Command } from '../../application/types.js';
import type { ProgressSummary } from '../../domain/types.js';
import { svgArrowRight, svgComet, svgMoon, svgStar, svgSun } from '../icons.js';

type FullState = AppState & { progress: ProgressSummary };

function createBackdrop(onClose: () => void, label: string): { backdrop: HTMLDivElement; card: HTMLDivElement } {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) onClose();
  });
  const card = document.createElement('div');
  card.className = 'modal-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', label);
  backdrop.appendChild(card);
  return { backdrop, card };
}

function buildThemeGrid(effectiveTheme: 'light' | 'dark', dispatch: (c: Command) => void): HTMLElement {
  const themeGrid = document.createElement('div');
  themeGrid.className = 'theme-grid';
  themeGrid.setAttribute('role', 'radiogroup');
  themeGrid.setAttribute('aria-label', COPY.theme);
  for (const mode of ['light', 'dark'] as const) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-card';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', effectiveTheme === mode ? 'true' : 'false');
    btn.innerHTML = `${mode === 'light' ? svgSun() : svgMoon()}<span>${mode === 'light' ? COPY.light : COPY.dark}</span>`;
    btn.addEventListener('click', () => dispatch({ type: 'SET_THEME', theme: mode }));
    themeGrid.appendChild(btn);
  }
  return themeGrid;
}

function renderSettingsModal(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const { backdrop, card } = createBackdrop(() => dispatch({ type: 'CLOSE_MODAL' }), COPY.settings);
  card.innerHTML = `<div class="modal-header"><h2 class="modal-title">${COPY.settings}</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>`;
  card.querySelector('[data-close]')?.addEventListener('click', () => dispatch({ type: 'CLOSE_MODAL' }));
  card.appendChild(buildThemeGrid(state.prefs.theme ?? state.systemTheme, dispatch));

  if (state.session.phase === 'playing') {
    const howBtn = document.createElement('button');
    howBtn.type = 'button';
    howBtn.className = 'secondary-btn';
    howBtn.textContent = COPY.howToPlay;
    howBtn.addEventListener('click', () => dispatch({ type: 'TUTORIAL_START' }));

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'danger-btn';
    restartBtn.textContent = COPY.restartLevel;
    restartBtn.addEventListener('click', () => dispatch({ type: 'RESTART_REQUEST' }));
    card.append(howBtn, restartBtn);
  }
  const notice = document.createElement('p');
  notice.className = 'local-notice';
  notice.textContent =
    state.storageBanner === 'temporary' ? COPY.progressWontSave : `${COPY.localOnlyNotice} ${COPY.localOnlyExtra}`;
  card.appendChild(notice);
  return backdrop;
}

function renderRestartModal(dispatch: (c: Command) => void): HTMLElement {
  const { backdrop, card } = createBackdrop(() => dispatch({ type: 'RESTART_CANCEL' }), COPY.restartTitle);
  card.innerHTML = `<h2 class="modal-title">${COPY.restartTitle}</h2><p class="home-tagline">${COPY.restartBody}</p>`;
  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const keep = document.createElement('button');
  keep.type = 'button';
  keep.className = 'secondary-btn';
  keep.dataset['autofocus'] = 'true';
  keep.textContent = COPY.keepPlaying;
  keep.addEventListener('click', () => dispatch({ type: 'RESTART_CANCEL' }));

  const confirm = document.createElement('button');
  confirm.type = 'button';
  confirm.className = 'danger-btn';
  confirm.textContent = COPY.restartConfirm;
  confirm.addEventListener('click', () => dispatch({ type: 'RESTART_CONFIRM' }));

  actions.append(keep, confirm);
  card.appendChild(actions);
  return backdrop;
}

function renderConflictModal(dispatch: (c: Command) => void, onReloadSaved: () => void): HTMLElement {
  const { backdrop, card } = createBackdrop(() => dispatch({ type: 'CONFLICT_KEEP_PLAYING' }), COPY.tabConflictTitle);
  card.innerHTML = `<h2 class="modal-title">${COPY.tabConflictTitle}</h2><p class="home-tagline">${COPY.tabConflictBody}</p>`;
  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const loadBtn = document.createElement('button');
  loadBtn.type = 'button';
  loadBtn.className = 'primary-btn';
  loadBtn.dataset['autofocus'] = 'true';
  loadBtn.textContent = COPY.loadSavedGame;
  loadBtn.addEventListener('click', onReloadSaved);

  const keepBtn = document.createElement('button');
  keepBtn.type = 'button';
  keepBtn.className = 'secondary-btn';
  keepBtn.textContent = COPY.keepPlayingHere;
  keepBtn.addEventListener('click', () => dispatch({ type: 'CONFLICT_KEEP_PLAYING' }));

  actions.append(loadBtn, keepBtn);
  card.appendChild(actions);
  return backdrop;
}

function buildWinStarWindow(state: FullState): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'win-stars';
  const { level, difficulty } = state.session;
  if (!level || !difficulty) return wrap;
  const list = state.progress.byDifficulty[difficulty].levels;
  const idx = list.findIndex((l) => l.id === level.id);
  const start = Math.max(0, Math.min(list.length - 5, idx - 2));
  for (const item of list.slice(start, start + 5)) {
    const el = document.createElement('div');
    el.className = 'win-star-item';
    el.innerHTML = `${svgStar(item.completed, 28)}<span>${item.ordinal}</span>`;
    wrap.appendChild(el);
  }
  return wrap;
}

function buildWinTitleAndSub(state: FullState): { heading: string; sub: string } {
  const { level, difficulty, wasAlreadyCompleted } = state.session;
  if (!level || !difficulty) return { heading: COPY.allComplete, sub: '' };
  const dp = state.progress.byDifficulty[difficulty];
  const info = state.progress.levels.get(level.id);
  if (state.progress.allComplete) {
    return { heading: COPY.allComplete, sub: `${state.progress.totalDone} / ${state.progress.totalCount}` };
  }
  if (!info?.nextLevelId) {
    return { heading: `${difficultyLabel(difficulty)} complete!`, sub: `${dp.done} / ${dp.total} stars in ${difficultyLabel(difficulty)}` };
  }
  if (wasAlreadyCompleted) {
    return { heading: COPY.solvedAgain, sub: `${dp.done} / ${dp.total} stars in ${difficultyLabel(difficulty)}` };
  }
  return { heading: `${levelTitle(difficulty, level.ordinal)} complete!`, sub: COPY.newStar };
}

function buildWinActions(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const level = state.session.level;
  const info = level ? state.progress.levels.get(level.id) : undefined;
  const actions = document.createElement('div');
  actions.className = 'home-actions';
  actions.style.margin = '0 auto';
  if (info?.nextLevelId) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'primary-btn';
    nextBtn.dataset['autofocus'] = 'true';
    nextBtn.innerHTML = `<span>${COPY.nextLevel}</span>${svgArrowRight()}`;
    nextBtn.addEventListener('click', () => dispatch({ type: 'OPEN_LEVEL', levelId: info.nextLevelId as string }));
    actions.appendChild(nextBtn);
  } else if (level) {
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'secondary-btn';
    replayBtn.textContent = COPY.replay;
    replayBtn.addEventListener('click', () => dispatch({ type: 'RESTART_CONFIRM' }));
    actions.appendChild(replayBtn);
  }
  const levelsBtn = document.createElement('button');
  levelsBtn.type = 'button';
  levelsBtn.className = info?.nextLevelId ? 'secondary-btn' : 'primary-btn';
  levelsBtn.textContent = COPY.levels;
  levelsBtn.addEventListener('click', () => dispatch({ type: 'NAVIGATE', route: { view: 'levels' } }));
  actions.appendChild(levelsBtn);
  return actions;
}

function renderWinModal(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const { heading, sub } = buildWinTitleAndSub(state);
  const { backdrop, card } = createBackdrop(() => dispatch({ type: 'NAVIGATE', route: { view: 'levels' } }), heading);
  const head = document.createElement('div');
  head.style.textAlign = 'center';
  head.innerHTML = `${svgComet(72)}<h2 class="modal-title">${heading}</h2><p class="home-tagline">${sub}</p>`;
  card.append(head, buildWinStarWindow(state));

  if (state.session.difficulty) {
    const dp = state.progress.byDifficulty[state.session.difficulty];
    const countLine = document.createElement('p');
    countLine.className = 'local-notice';
    countLine.textContent = `${dp.done} / ${dp.total} stars in ${difficultyLabel(state.session.difficulty)}`;
    card.appendChild(countLine);
  }
  if (state.lastWinTemporary) {
    const warn = document.createElement('div');
    warn.className = 'banner-bar';
    warn.textContent = COPY.winTemporaryNotice;
    card.appendChild(warn);
  }
  card.appendChild(buildWinActions(state, dispatch));
  return backdrop;
}

export function renderActiveModal(
  state: FullState,
  dispatch: (c: Command) => void,
  onReloadSaved: () => void
): HTMLElement | null {
  if (state.modal === 'settings') return renderSettingsModal(state, dispatch);
  if (state.modal === 'restart') return renderRestartModal(dispatch);
  if (state.modal === 'conflict') return renderConflictModal(dispatch, onReloadSaved);
  if (state.session.phase === 'won') return renderWinModal(state, dispatch);
  return null;
}
