import { inspectBoard } from '../domain/board.js';
import { planHint } from '../domain/hints.js';
import { deriveProgress } from '../domain/progress.js';
import type {
  Catalog,
  Difficulty,
  Grid,
  LevelId,
  LevelRecordV1,
  ProgressSummary,
  RuntimeLevel
} from '../domain/types.js';
import { digitBit } from '../domain/units.js';
import type { AppState, Attempt, Command, Effect, ReduceResult, Session } from './types.js';

let attemptCounter = 0;

function nextAttemptId(): string {
  attemptCounter++;
  return `att-${attemptCounter}`;
}

function emptyEntries(): Grid {
  return '0'.repeat(81);
}

function emptyNotes(): number[] {
  return Array.from({ length: 81 }, () => 0);
}

function createIdleSession(): Session {
  return {
    phase: 'idle',
    level: null,
    difficulty: null,
    attempt: null,
    inspection: null,
    selected: null,
    pencil: false,
    undo: [],
    hint: null,
    save: 'clean',
    wasAlreadyCompleted: false,
    loadError: null
  };
}

function withProgress(state: AppState): AppState & { progress: ProgressSummary } {
  return { ...state, progress: deriveProgress(state.catalog, state.records) };
}

function ok(state: AppState, effects: Effect[] = []): ReduceResult {
  return { state: withProgress(state), effects };
}

export function createInitialState(
  catalog: Catalog,
  systemTheme: 'light' | 'dark'
): AppState & { progress: ProgressSummary } {
  return withProgress({
    bootStatus: 'booting',
    bootTimedOut: false,
    catalog,
    records: new Map(),
    corruptIds: new Set(),
    futureIds: new Set(),
    prefs: { schema: 1, theme: null, tutorialSeen: false },
    systemTheme,
    route: { view: 'home' },
    originView: 'home',
    selectedDifficulty: 'easy',
    loadToken: 0,
    session: createIdleSession(),
    tutorialStep: 0,
    modal: null,
    feedback: null,
    storageBanner: 'none',
    lastWinTemporary: false
  });
}

function replaceChar(str: string, index: number, ch: string): string {
  return str.slice(0, index) + ch + str.slice(index + 1);
}

function buildMoveEffect(state: AppState, attempt: Attempt, givens: Grid): Effect[] {
  if (state.session.save === 'temporary' || state.storageBanner === 'temporary') return [];
  const expectedRev = state.records.get(attempt.levelId)?.rev ?? 0;
  return [
    {
      type: 'COMMIT_MOVE',
      expectedRev,
      change: {
        kind: 'move',
        id: attempt.levelId,
        givens,
        attemptId: attempt.attemptId,
        entries: attempt.entries,
        notes: [...attempt.notes]
      }
    }
  ];
}

function buildWinEffect(state: AppState, attempt: Attempt, givens: Grid): Effect[] {
  const expectedRev = state.records.get(attempt.levelId)?.rev ?? 0;
  return [{ type: 'COMMIT_WIN', expectedRev, change: { kind: 'win', id: attempt.levelId, givens, attemptId: attempt.attemptId } }];
}

function buildEditedAttempt(attempt: Attempt, cell: number, nextValue: number, nextNoteMask: number): Attempt {
  const entries = replaceChar(attempt.entries, cell, String(nextValue));
  const notes = [...attempt.notes];
  notes[cell] = nextNoteMask;
  return { ...attempt, entries, notes, boardRevision: attempt.boardRevision + 1 };
}

function applyCellEdit(
  state: AppState,
  cell: number,
  nextValue: number,
  nextNoteMask: number,
  recordUndo: boolean,
  feedback: AppState['feedback'] = null
): ReduceResult {
  const { level, attempt } = state.session;
  if (!level || !attempt) return ok(state);
  const undo = recordUndo
    ? [...state.session.undo, { cell, beforeValue: Number(attempt.entries[cell] ?? '0'), beforeNotes: attempt.notes[cell] ?? 0 }]
    : state.session.undo;
  const nextAttempt = buildEditedAttempt(attempt, cell, nextValue, nextNoteMask);
  const inspection = inspectBoard(level.givens, nextAttempt.entries);
  const save = state.storageBanner === 'temporary' ? 'temporary' : 'pending';
  const baseSession = { ...state.session, attempt: nextAttempt, inspection, undo, hint: null, save } as Session;
  if (inspection.isValidComplete) {
    return ok({ ...state, feedback: null, session: { ...baseSession, phase: 'settling' } }, buildWinEffect(state, nextAttempt, level.givens));
  }
  const nextFeedback = inspection.isComplete ? { key: 'fullWithErrors' as const } : feedback;
  return ok({ ...state, feedback: nextFeedback, session: baseSession }, buildMoveEffect(state, nextAttempt, level.givens));
}

function applyPencilDigit(state: AppState, cell: number, digit: number, curVal: number): ReduceResult {
  if (curVal !== 0) return ok({ ...state, feedback: { key: 'emptyForNotes' } });
  const nextMask = (state.session.attempt?.notes[cell] ?? 0) ^ digitBit(digit);
  return applyCellEdit(state, cell, 0, nextMask, true);
}

function canEditBoard(state: AppState, digit: number): boolean {
  const { phase, level, attempt } = state.session;
  return phase === 'playing' && level !== null && attempt !== null && digit >= 1 && digit <= 9;
}

function handleDigit(state: AppState, digit: number): ReduceResult {
  if (!canEditBoard(state, digit)) return ok(state);
  const { level, attempt, selected, pencil } = state.session;
  if (selected === null) return ok({ ...state, feedback: { key: 'pickSquareFirst' } });
  if (!level || !attempt || level.givens[selected] !== '0') {
    return ok({ ...state, feedback: { key: 'fixedNumber' } });
  }
  const curVal = Number(attempt.entries[selected] ?? '0');
  if (pencil) return applyPencilDigit(state, selected, digit, curVal);
  return curVal === digit ? ok(state) : applyCellEdit(state, selected, digit, 0, true);
}

function handleErase(state: AppState): ReduceResult {
  const { phase, level, attempt, selected } = state.session;
  if (phase !== 'playing' || !level || !attempt || selected === null) return ok(state);
  if (level.givens[selected] !== '0') return ok(state);
  const empty = Number(attempt.entries[selected] ?? '0') === 0 && (attempt.notes[selected] ?? 0) === 0;
  return empty ? ok(state) : applyCellEdit(state, selected, 0, 0, true);
}

function handleUndo(state: AppState): ReduceResult {
  const { phase, level, attempt, undo } = state.session;
  const last = undo[undo.length - 1];
  if (phase !== 'playing' || !level || !attempt || !last) return ok(state);
  const trimmed: AppState = { ...state, session: { ...state.session, undo: undo.slice(0, -1), selected: last.cell } };
  return applyCellEdit(trimmed, last.cell, last.beforeValue, last.beforeNotes, false);
}

function handleOpenLevel(state: AppState, levelId: LevelId, from?: 'home' | 'levels'): ReduceResult {
  const info = deriveProgress(state.catalog, state.records).levels.get(levelId);
  if (!info) {
    const nextRoute = { view: 'levels' as const };
    return ok({ ...state, route: nextRoute }, [{ type: 'SYNC_HASH', route: nextRoute }]);
  }
  if (!info.unlocked) {
    return ok({ ...state, feedback: { key: 'lockedLevel', levelName: `${info.difficulty} ${info.prerequisiteOrdinal ?? 1}` } });
  }
  const loadToken = state.loadToken + 1;
  const route = { view: 'play' as const, levelId };
  return ok(
    {
      ...state,
      route,
      originView: from ?? state.originView,
      selectedDifficulty: info.difficulty,
      loadToken,
      modal: null,
      feedback: null,
      lastWinTemporary: false,
      session: { ...createIdleSession(), phase: 'loading', difficulty: info.difficulty }
    },
    [
      { type: 'SYNC_HASH', route },
      { type: 'LOAD_PACK', loadToken, packRef: info.packRef, levelId, difficulty: info.difficulty }
    ]
  );
}

function buildInitialAttempt(level: RuntimeLevel, record: LevelRecordV1 | undefined): Attempt {
  const active = record?.active;
  if (active) {
    return { attemptId: active.attemptId, levelId: level.id, entries: active.entries, notes: [...active.notes], boardRevision: 0 };
  }
  return { attemptId: nextAttemptId(), levelId: level.id, entries: emptyEntries(), notes: emptyNotes(), boardRevision: 0 };
}

function handlePackLoaded(state: AppState, loadToken: number, level: RuntimeLevel, difficulty: Difficulty): ReduceResult {
  if (loadToken !== state.loadToken) return ok(state);
  const existing = state.records.get(level.id);
  const attempt = buildInitialAttempt(level, existing);
  return ok({
    ...state,
    tutorialStep: state.prefs.tutorialSeen ? 0 : 1,
    session: {
      phase: 'playing',
      level,
      difficulty,
      attempt,
      inspection: inspectBoard(level.givens, attempt.entries),
      selected: null,
      pencil: false,
      undo: [],
      hint: null,
      save: state.storageBanner === 'temporary' ? 'temporary' : 'clean',
      wasAlreadyCompleted: existing !== undefined && existing.firstWinSeq !== null,
      loadError: null
    }
  });
}

function handleHint(state: AppState): ReduceResult {
  const { phase, level, attempt, difficulty, selected, hint } = state.session;
  if (phase !== 'playing' || !level || !attempt || !difficulty) return ok(state);
  if (hint) return ok({ ...state, session: { ...state.session, hint: null, selected: hint.originalSelected } });
  const result = planHint(level.givens, attempt.entries, { difficulty, solution: level.solution }, selected);
  return ok({
    ...state,
    feedback: null,
    session: {
      ...state.session,
      hint: { attemptId: attempt.attemptId, revision: attempt.boardRevision, originalSelected: selected, result, stage: 0 }
    }
  });
}

function handleHintAdvance(state: AppState): ReduceResult {
  const { hint, attempt } = state.session;
  if (!hint || !attempt || hint.attemptId !== attempt.attemptId || hint.revision !== attempt.boardRevision) return ok(state);
  if (hint.result.kind !== 'proof') return ok(state);
  const nextStage = Math.min(hint.result.steps.length, hint.stage + 1);
  return ok({ ...state, session: { ...state.session, hint: { ...hint, stage: nextStage } } });
}

function applyHintFill(state: AppState, level: RuntimeLevel, attempt: Attempt): ReduceResult {
  const hint = state.session.hint;
  if (!hint || hint.result.kind !== 'proof' || hint.stage < hint.result.steps.length) return ok(state);
  const last = hint.result.steps[hint.result.steps.length - 1];
  if (!last || last.kind !== 'place') return ok(state);
  const { cell, digit } = last.move;
  const editableEmpty = level.givens[cell] === '0' && attempt.entries[cell] === '0';
  if (!editableEmpty || Number(level.solution[cell]) !== digit) return ok(state);
  return applyCellEdit({ ...state, session: { ...state.session, selected: cell } }, cell, digit, 0, true, {
    key: 'filledHint',
    digit
  });
}

function isHintCurrent(session: Session): boolean {
  const { phase, level, attempt, hint } = session;
  return (
    phase === 'playing' &&
    level !== null &&
    attempt !== null &&
    hint !== null &&
    hint.attemptId === attempt.attemptId &&
    hint.revision === attempt.boardRevision
  );
}

function handleHintApply(state: AppState, mode: 'fill' | 'clear'): ReduceResult {
  if (!isHintCurrent(state.session)) return ok(state);
  const { level, attempt, hint } = state.session;
  if (!level || !attempt || !hint) return ok(state);
  if (mode === 'clear' && hint.result.kind === 'mistake') {
    const cell = hint.result.cell;
    if (level.givens[cell] !== '0') return ok(state);
    return applyCellEdit({ ...state, session: { ...state.session, selected: cell } }, cell, 0, 0, true, {
      key: 'clearedMistake'
    });
  }
  return mode === 'fill' ? applyHintFill(state, level, attempt) : ok(state);
}

function handleRestartConfirm(state: AppState): ReduceResult {
  const { level, attempt } = state.session;
  if (!level || !attempt) return ok({ ...state, modal: null });
  const fresh: Attempt = { attemptId: nextAttemptId(), levelId: level.id, entries: emptyEntries(), notes: emptyNotes(), boardRevision: 0 };
  const expectedRev = state.records.get(level.id)?.rev ?? 0;
  const effects: Effect[] =
    state.storageBanner === 'temporary'
      ? []
      : [{ type: 'COMMIT_MOVE', expectedRev, change: { kind: 'restart', id: level.id, givens: level.givens, attemptId: fresh.attemptId } }];
  return ok(
    {
      ...state,
      modal: null,
      feedback: null,
      session: {
        ...state.session,
        phase: 'playing',
        attempt: fresh,
        inspection: inspectBoard(level.givens, fresh.entries),
        selected: null,
        pencil: false,
        undo: [],
        hint: null,
        save: state.storageBanner === 'temporary' ? 'temporary' : 'pending'
      }
    },
    effects
  );
}

function handleCommitOk(state: AppState, levelId: LevelId, attemptId: string, record: LevelRecordV1, isWin: boolean): ReduceResult {
  const records = new Map(state.records);
  records.set(levelId, record);
  const same = state.session.attempt?.attemptId === attemptId && state.session.attempt.levelId === levelId;
  const session: Session = same ? { ...state.session, phase: isWin ? 'won' : state.session.phase, save: 'clean' } : state.session;
  return ok({ ...state, records, session });
}

function handleCommitTemp(state: AppState, levelId: LevelId, isWin: boolean): ReduceResult {
  const records = new Map(state.records);
  if (isWin && state.session.level?.id === levelId) {
    const prev = records.get(levelId);
    const seq = Date.now();
    records.set(levelId, {
      schema: 1,
      id: levelId,
      givens: state.session.level.givens,
      rev: (prev?.rev ?? 0) + 1,
      firstWinSeq: prev?.firstWinSeq ?? seq,
      lastWinSeq: seq,
      active: null
    });
  }
  return ok({
    ...state,
    records,
    session: { ...state.session, phase: isWin ? 'won' : state.session.phase, save: 'temporary' },
    storageBanner: 'temporary',
    lastWinTemporary: isWin
  });
}

function handleStorageCommands(state: AppState, cmd: Command): ReduceResult | null {
  switch (cmd.type) {
    case 'STORAGE_BOOT_OK': {
      const banner = cmd.futureIds.length > 0 ? 'future' : state.storageBanner;
      return ok({ ...state, bootStatus: 'ready', records: cmd.records, prefs: cmd.prefs, corruptIds: new Set(cmd.corruptIds), futureIds: new Set(cmd.futureIds), storageBanner: banner });
    }
    case 'STORAGE_BOOT_TIMEOUT':
      return ok({ ...state, bootTimedOut: true });
    case 'STORAGE_BOOT_TEMPORARY':
      return ok({ ...state, bootStatus: 'ready', storageBanner: 'temporary' });
    case 'STORAGE_COMMIT_OK':
      return handleCommitOk(state, cmd.levelId, cmd.attemptId, cmd.record, cmd.isWin);
    case 'STORAGE_COMMIT_CONFLICT': {
      const phase = state.session.phase === 'settling' ? 'playing' : state.session.phase;
      return ok({ ...state, modal: 'conflict', storageBanner: 'conflict', session: { ...state.session, save: 'conflict', phase } });
    }
    case 'STORAGE_COMMIT_TEMP':
      return handleCommitTemp(state, cmd.levelId, cmd.isWin);
    case 'STORAGE_VERSION_CHANGE':
      return ok({ ...state, storageBanner: 'versionchange' });
    default:
      return null;
  }
}

function handleTutorialCommands(state: AppState, cmd: Command): ReduceResult | null {
  if (cmd.type === 'TUTORIAL_START') return ok({ ...state, modal: null, tutorialStep: 1 });
  if (cmd.type === 'TUTORIAL_NEXT') return ok({ ...state, tutorialStep: state.tutorialStep === 1 ? 2 : 0 });
  if (cmd.type === 'TUTORIAL_SKIP' || cmd.type === 'TUTORIAL_COMPLETE') {
    return ok({ ...state, tutorialStep: 0, prefs: { ...state.prefs, tutorialSeen: true } }, [{ type: 'SAVE_PREFS', patch: { tutorialSeen: true } }]);
  }
  return null;
}

function handleUiCommands(state: AppState, cmd: Command): ReduceResult | null {
  const tut = handleTutorialCommands(state, cmd);
  if (tut) return tut;
  switch (cmd.type) {
    case 'SELECT_DIFFICULTY':
      return ok({ ...state, selectedDifficulty: cmd.difficulty, feedback: null });
    case 'OPEN_SETTINGS':
      return ok({ ...state, modal: 'settings' });
    case 'CLOSE_MODAL':
      return ok({ ...state, modal: null });
    case 'SET_THEME':
      return ok({ ...state, prefs: { ...state.prefs, theme: cmd.theme } }, [{ type: 'SAVE_PREFS', patch: { theme: cmd.theme } }]);
    case 'DISMISS_FEEDBACK':
      return ok({ ...state, feedback: null });
    default:
      return null;
  }
}

function handleConflictLoadSaved(state: AppState, record: LevelRecordV1 | null): ReduceResult {
  const level = state.session.level;
  if (!level) return ok({ ...state, modal: null });
  const records = new Map(state.records);
  if (record) records.set(level.id, record);
  const attempt = buildInitialAttempt(level, record ?? undefined);
  return ok({
    ...state,
    records,
    modal: null,
    storageBanner: 'none',
    session: {
      ...state.session,
      phase: 'playing',
      attempt,
      inspection: inspectBoard(level.givens, attempt.entries),
      undo: [],
      hint: null,
      save: 'clean'
    }
  });
}

function handleHintCommands(state: AppState, cmd: Command): ReduceResult | null {
  switch (cmd.type) {
    case 'HINT':
      return handleHint(state);
    case 'HINT_EXPLAIN':
    case 'HINT_NEXT':
      return handleHintAdvance(state);
    case 'HINT_FILL_ONE':
      return handleHintApply(state, 'fill');
    case 'HINT_CLEAR_IT':
      return handleHintApply(state, 'clear');
    case 'HINT_DISMISS':
      return ok({
        ...state,
        session: { ...state.session, hint: null, selected: state.session.hint?.originalSelected ?? state.session.selected }
      });
    default:
      return null;
  }
}

function handlePlayCommands(state: AppState, cmd: Command): ReduceResult | null {
  switch (cmd.type) {
    case 'SELECT':
      return ok({ ...state, feedback: null, session: { ...state.session, selected: cmd.cell, hint: null } });
    case 'DIGIT':
      return handleDigit(state, cmd.digit);
    case 'ERASE':
      return handleErase(state);
    case 'UNDO':
      return handleUndo(state);
    case 'TOGGLE_NOTES':
      return state.session.phase === 'playing'
        ? ok({ ...state, session: { ...state.session, pencil: !state.session.pencil } })
        : ok(state);
    default:
      return handleHintCommands(state, cmd);
  }
}

function handleRestartAndConflict(state: AppState, cmd: Command): ReduceResult | null {
  switch (cmd.type) {
    case 'RESTART_REQUEST':
      return ok({ ...state, modal: 'restart' });
    case 'RESTART_CANCEL':
      return ok({ ...state, modal: null });
    case 'RESTART_CONFIRM':
      return handleRestartConfirm(state);
    case 'CONFLICT_KEEP_PLAYING':
      return ok({ ...state, modal: null, storageBanner: 'temporary', session: { ...state.session, save: 'temporary' } });
    case 'CONFLICT_LOAD_SAVED':
      return handleConflictLoadSaved(state, cmd.record);
    default:
      return null;
  }
}

function handleNavAndLifecycle(state: AppState, cmd: Command): ReduceResult {
  const rc = handleRestartAndConflict(state, cmd);
  if (rc) return rc;
  switch (cmd.type) {
    case 'NAVIGATE':
      if (cmd.route.view === 'play') return handleOpenLevel(state, cmd.route.levelId, cmd.from);
      return ok(
        { ...state, route: cmd.route, loadToken: state.loadToken + 1, modal: null, feedback: null, session: createIdleSession() },
        [{ type: 'SYNC_HASH', route: cmd.route }]
      );
    case 'OPEN_LEVEL':
      return handleOpenLevel(state, cmd.levelId, cmd.from);
    case 'PACK_LOADED':
      return handlePackLoaded(state, cmd.loadToken, cmd.level, cmd.difficulty);
    case 'PACK_LOAD_ERROR':
      return cmd.loadToken === state.loadToken
        ? ok({ ...state, session: { ...state.session, phase: 'loadError', loadError: cmd.message } })
        : ok(state);
    default:
      return ok(state);
  }
}

export function reduce(state: AppState, cmd: Command): ReduceResult {
  return (
    handleStorageCommands(state, cmd) ??
    handleUiCommands(state, cmd) ??
    handlePlayCommands(state, cmd) ??
    handleNavAndLifecycle(state, cmd)
  );
}
