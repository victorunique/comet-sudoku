import {
  COPY,
  formatCellCoords,
  formatConflictMessage,
  formatHintStage,
  levelTitle
} from '../../copy/en-GB.js';
import type { AppState, Command } from '../../application/types.js';
import type { ProgressSummary } from '../../domain/types.js';
import { maskToDigits } from '../../domain/units.js';
import type { BoardView } from '../board-view.js';
import {
  svgBack,
  svgBulb,
  svgComet,
  svgErase,
  svgMap,
  svgPencil,
  svgSettings,
  svgUndo
} from '../icons.js';
import type { LayoutMetrics } from '../layout.js';

type FullState = AppState & { progress: ProgressSummary };

function renderBanner(state: FullState): HTMLElement | null {
  if (state.storageBanner === 'none') return null;
  const bar = document.createElement('div');
  bar.className = 'banner-bar';
  bar.setAttribute('role', 'status');
  if (state.storageBanner === 'temporary') bar.textContent = COPY.progressWontSave;
  else if (state.storageBanner === 'future') bar.textContent = COPY.futureVersionBanner;
  else if (state.storageBanner === 'versionchange') bar.textContent = COPY.futureVersionBanner;
  else bar.textContent = COPY.tabConflictTitle;
  return bar;
}

function makeIconBtn(label: string, icon: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'icon-btn';
  btn.setAttribute('aria-label', label);
  btn.innerHTML = icon;
  btn.addEventListener('click', onClick);
  return btn;
}

function buildTopbar(state: FullState, dispatch: (c: Command) => void, layout: LayoutMetrics): HTMLElement {
  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  const backRoute = state.originView === 'home' ? ({ view: 'home' } as const) : ({ view: 'levels' } as const);
  const backBtn = makeIconBtn(state.originView === 'home' ? 'Back to Home' : 'Back to Levels', svgBack(), () =>
    dispatch({ type: 'NAVIGATE', route: backRoute })
  );
  const title = document.createElement('h1');
  title.className = 'topbar-title';
  const { level, difficulty } = state.session;
  title.textContent = level && difficulty ? levelTitle(difficulty, level.ordinal) : COPY.appTitle;

  const right = document.createElement('div');
  right.style.display = 'flex';
  right.style.gap = '8px';
  if (layout.mode === 'regular-dual') {
    right.appendChild(makeIconBtn(COPY.levels, svgMap(), () => dispatch({ type: 'NAVIGATE', route: { view: 'levels' } })));
  }
  right.appendChild(makeIconBtn(COPY.settings, svgSettings(), () => dispatch({ type: 'OPEN_SETTINGS' })));
  topbar.append(backBtn, title, right);
  return topbar;
}

function renderTutorialCard(step: 1 | 2, dispatch: (c: Command) => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'status-card is-hint';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', COPY.howToPlay);
  const text = step === 1 ? COPY.tutorialStep1 : COPY.tutorialStep2;
  const nextLabel = step === 1 ? COPY.next : COPY.gotIt;
  card.innerHTML = `<div class="status-card-main">${svgComet(38)}<span>${text} (${step} of 2)</span></div>`;

  const actions = document.createElement('div');
  actions.className = 'status-card-actions';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'chip-btn';
  nextBtn.textContent = nextLabel;
  nextBtn.addEventListener('click', () =>
    dispatch(step === 1 ? { type: 'TUTORIAL_NEXT' } : { type: 'TUTORIAL_COMPLETE' })
  );
  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'chip-btn is-ghost';
  skipBtn.textContent = COPY.skip;
  skipBtn.addEventListener('click', () => dispatch({ type: 'TUTORIAL_SKIP' }));
  actions.append(nextBtn, skipBtn);
  card.appendChild(actions);
  return card;
}

function buildHintActionBtn(action: string, dispatch: (c: Command) => void): HTMLButtonElement | null {
  if (action === 'none') return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip-btn';
  if (action === 'explain') {
    btn.textContent = COPY.explain;
    btn.addEventListener('click', () => dispatch({ type: 'HINT_EXPLAIN' }));
  } else if (action === 'next_step') {
    btn.textContent = COPY.nextStep;
    btn.addEventListener('click', () => dispatch({ type: 'HINT_NEXT' }));
  } else if (action === 'fill_one') {
    btn.textContent = COPY.fillOne;
    btn.addEventListener('click', () => dispatch({ type: 'HINT_FILL_ONE' }));
  } else if (action === 'clear_it') {
    btn.textContent = COPY.clearIt;
    btn.addEventListener('click', () => dispatch({ type: 'HINT_CLEAR_IT' }));
  }
  return btn;
}

function renderHintCard(state: FullState, dispatch: (c: Command) => void): HTMLElement | null {
  const hint = state.session.hint;
  if (!hint) return null;
  const formatted = formatHintStage(hint.result, hint.stage);
  const card = document.createElement('div');
  card.className = `status-card ${hint.result.kind === 'conflict' ? 'is-conflict' : 'is-hint'}`;
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `<div class="status-card-main">${svgComet(38)}<span>${formatted.text}</span></div>`;

  const actions = document.createElement('div');
  actions.className = 'status-card-actions';
  const actBtn = buildHintActionBtn(formatted.action, dispatch);
  if (actBtn) actions.appendChild(actBtn);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'chip-btn is-ghost';
  closeBtn.setAttribute('aria-label', 'Close hint');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => dispatch({ type: 'HINT_DISMISS' }));
  actions.appendChild(closeBtn);
  card.appendChild(actions);
  return card;
}

function mapExplicitFeedback(fb: AppState['feedback']): { text: string; isConflict: boolean } | null {
  if (!fb) return null;
  switch (fb.key) {
    case 'pickSquareFirst':
      return { text: COPY.pickSquareFirst, isConflict: false };
    case 'fixedNumber':
      return { text: COPY.fixedNumber, isConflict: false };
    case 'emptyForNotes':
      return { text: COPY.emptyForNotes, isConflict: false };
    case 'fullWithErrors':
      return { text: COPY.fullWithErrors, isConflict: true };
    case 'filledHint':
      return { text: `${fb.digit ?? ''} is in place. Your turn!`, isConflict: false };
    case 'clearedMistake':
      return { text: 'Square cleared. Your turn!', isConflict: false };
    default:
      return null;
  }
}

function resolveDefaultPrompt(state: FullState): { text: string; isConflict: boolean } {
  const { selected, pencil, attempt, level, difficulty } = state.session;
  const notes = selected !== null && attempt ? maskToDigits(attempt.notes[selected] ?? 0) : [];
  if (selected !== null && notes.length > 0) {
    return { text: `Notes in ${formatCellCoords(selected)}: ${notes.join(', ')}`, isConflict: false };
  }
  if (pencil) return { text: COPY.notesOnPrompt, isConflict: false };
  if (level?.ordinal === 1 && difficulty === 'easy') return { text: COPY.tutorialFirstMove, isConflict: false };
  return { text: 'Pick a square.', isConflict: false };
}

function resolveFeedbackText(state: FullState): { text: string; isConflict: boolean } {
  const { inspection, selected } = state.session;
  if (inspection && inspection.conflicts.cells.length > 0) {
    const selVal = selected !== null ? (inspection.values[selected] ?? null) : null;
    return { text: formatConflictMessage(inspection.conflicts.units, selVal), isConflict: true };
  }
  return mapExplicitFeedback(state.feedback) ?? resolveDefaultPrompt(state);
}

function renderStatusCard(state: FullState, dispatch: (c: Command) => void, layout: LayoutMetrics): HTMLElement {
  if (state.tutorialStep === 1 || state.tutorialStep === 2) {
    return renderTutorialCard(state.tutorialStep, dispatch);
  }
  const hintCard = renderHintCard(state, dispatch);
  if (hintCard) return hintCard;

  const { text, isConflict } = resolveFeedbackText(state);
  const card = document.createElement('div');
  card.className = `status-card ${isConflict ? 'is-conflict' : ''}`;
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `<div class="status-card-main">${svgComet(36)}<span>${text}</span></div>`;

  const sel = state.session.selected;
  if (layout.isTabletNotes && sel !== null && state.session.attempt) {
    const notes = maskToDigits(state.session.attempt.notes[sel] ?? 0);
    if (notes.length > 0) {
      const pills = document.createElement('div');
      pills.className = 'notes-pills';
      pills.innerHTML = notes.map((d) => `<span class="note-pill">${d}</span>`).join('');
      card.appendChild(pills);
    }
  }
  return card;
}

function canEraseSelection(state: FullState): boolean {
  const { phase, level, attempt, selected } = state.session;
  if (phase !== 'playing' || !level || !attempt || selected === null) return false;
  if (level.givens[selected] !== '0') return false;
  return attempt.entries[selected] !== '0' || (attempt.notes[selected] ?? 0) !== 0;
}

function makeToolBtn(
  html: string,
  disabled: boolean,
  onClick: () => void,
  extraClass = ''
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `tool-btn ${extraClass}`.trim();
  btn.disabled = disabled;
  btn.innerHTML = html;
  btn.addEventListener('click', onClick);
  return btn;
}

function renderToolsRow(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const row = document.createElement('div');
  row.className = 'tools-row';
  const off = state.session.phase !== 'playing';
  const undoBtn = makeToolBtn(`${svgUndo()}<span>${COPY.undo}</span>`, off || state.session.undo.length === 0, () =>
    dispatch({ type: 'UNDO' })
  );
  const eraseBtn = makeToolBtn(`${svgErase()}<span>${COPY.erase}</span>`, off || !canEraseSelection(state), () =>
    dispatch({ type: 'ERASE' })
  );
  const notesHtml = `${svgPencil()}<span>${COPY.notes}</span>${state.session.pencil ? '<span class="notes-check" aria-hidden="true">✓</span>' : ''}`;
  const notesBtn = makeToolBtn(notesHtml, off, () => dispatch({ type: 'TOGGLE_NOTES' }));
  notesBtn.setAttribute('aria-pressed', state.session.pencil ? 'true' : 'false');
  const hintBtn = makeToolBtn(`${svgBulb()}<span>${COPY.hint}</span>`, off, () => dispatch({ type: 'HINT' }), 'is-hint-btn');
  hintBtn.setAttribute('aria-expanded', state.session.hint !== null ? 'true' : 'false');
  row.append(undoBtn, eraseBtn, notesBtn, hintBtn);
  return row;
}

function makeDigitKey(d: number, isNotes: boolean, disabled: boolean, dispatch: (c: Command) => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `digit-key ${isNotes ? 'is-notes-mode' : ''}`;
  btn.disabled = disabled;
  btn.textContent = String(d);
  btn.setAttribute('aria-label', isNotes ? `Note ${d}` : `Number ${d}`);
  btn.addEventListener('click', () => dispatch({ type: 'DIGIT', digit: d }));
  return btn;
}

function renderKeypad(state: FullState, dispatch: (c: Command) => void, layout: LayoutMetrics): HTMLElement {
  const pad = document.createElement('div');
  pad.className = `keypad mode-${layout.keypad}`;
  const isNotes = state.session.pencil;
  const disabled = state.session.phase !== 'playing';

  if (layout.keypad === '5+4') {
    const r1 = document.createElement('div');
    r1.className = 'keypad-row';
    for (let d = 1; d <= 5; d++) r1.appendChild(makeDigitKey(d, isNotes, disabled, dispatch));
    const r2 = document.createElement('div');
    r2.className = 'keypad-row';
    for (let d = 6; d <= 9; d++) r2.appendChild(makeDigitKey(d, isNotes, disabled, dispatch));
    pad.append(r1, r2);
    return pad;
  }
  for (let d = 1; d <= 9; d++) pad.appendChild(makeDigitKey(d, isNotes, disabled, dispatch));
  return pad;
}

function renderLoadError(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const main = document.createElement('main');
  main.className = 'home-view';
  main.innerHTML = `${svgComet(72)}<p class="home-tagline">${COPY.packLoadError}</p>`;
  const actions = document.createElement('div');
  actions.className = 'home-actions';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'primary-btn';
  retry.textContent = COPY.tryAgain;
  retry.addEventListener('click', () => {
    if (state.route.view === 'play') dispatch({ type: 'OPEN_LEVEL', levelId: state.route.levelId });
  });
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'secondary-btn';
  back.textContent = COPY.levels;
  back.addEventListener('click', () => dispatch({ type: 'NAVIGATE', route: { view: 'levels' } }));
  actions.append(retry, back);
  main.appendChild(actions);
  return main;
}

export class PlayViewHost {
  readonly root: HTMLDivElement;
  private readonly topSlot: HTMLDivElement;
  private readonly bannerSlot: HTMLDivElement;
  private readonly stage: HTMLElement;
  private readonly boardWrap: HTMLDivElement;
  private readonly controlsCol: HTMLDivElement;
  private readonly boardView: BoardView;

  constructor(boardView: BoardView) {
    this.boardView = boardView;
    this.root = document.createElement('div');
    this.root.className = 'app-shell';
    this.bannerSlot = document.createElement('div');
    this.topSlot = document.createElement('div');
    this.stage = document.createElement('main');
    this.stage.className = 'play-stage';
    this.boardWrap = document.createElement('div');
    this.boardWrap.className = 'board-scroll-wrap';
    this.boardWrap.appendChild(boardView.root);
    this.controlsCol = document.createElement('div');
    this.controlsCol.className = 'play-controls-col';
    this.stage.append(this.boardWrap, this.controlsCol);
    this.root.append(this.bannerSlot, this.topSlot, this.stage);
  }

  render(state: FullState, dispatch: (c: Command) => void, layout: LayoutMetrics): void {
    this.bannerSlot.replaceChildren();
    const banner = renderBanner(state);
    if (banner) this.bannerSlot.appendChild(banner);
    this.topSlot.replaceChildren(buildTopbar(state, dispatch, layout));

    if (state.session.phase === 'loadError') {
      this.stage.replaceChildren(renderLoadError(state, dispatch));
      return;
    }
    if (state.session.phase === 'loading') {
      const loading = document.createElement('p');
      loading.className = 'home-tagline';
      loading.textContent = COPY.loadingApp;
      this.stage.replaceChildren(loading);
      return;
    }
    if (!this.stage.contains(this.boardWrap)) {
      this.stage.replaceChildren(this.boardWrap, this.controlsCol);
    }
    this.stage.className = `play-stage mode-${layout.mode}`;
    this.boardView.render(state, layout.boardSize);

    const kids: HTMLElement[] = [renderStatusCard(state, dispatch, layout)];
    if (state.tutorialStep === 0) {
      kids.push(renderToolsRow(state, dispatch), renderKeypad(state, dispatch, layout));
    }
    this.controlsCol.replaceChildren(...kids);
  }
}
