import { describe, expect, it } from 'vitest';
import { createInitialState, reduce } from '../../../src/application/reducer.js';
import { parseHash, toHash } from '../../../src/application/router.js';
import type { Catalog, RuntimeLevel } from '../../../src/domain/types.js';
import { digitBit } from '../../../src/domain/units.js';

const E1_GIVENS =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const E1_SOLUTION =
  '473815629158962473629347158236478591784159236591623784817596342965234817342781965';

const CATALOG: Catalog = {
  schema: 1,
  catalogVersion: '1.0.0',
  releaseId: 'rel-1',
  packs: [
    {
      packId: 'easy-01',
      packVersion: 1,
      difficulty: 'easy',
      url: '/packs/easy-01.json',
      entries: [
        { id: 'cs-000001', ordinal: 1, givens: E1_GIVENS },
        { id: 'cs-000002', ordinal: 2, givens: E1_GIVENS }
      ]
    }
  ]
};

const LEVEL_1: RuntimeLevel = {
  id: 'cs-000001',
  ordinal: 1,
  givens: E1_GIVENS,
  solution: E1_SOLUTION
};

function bootPlayingState() {
  let state = createInitialState(CATALOG, 'light');
  state = reduce(state, {
    type: 'STORAGE_BOOT_OK',
    records: new Map(),
    prefs: { schema: 1, theme: null, tutorialSeen: true },
    corruptIds: [],
    futureIds: []
  }).state;
  const openRes = reduce(state, { type: 'OPEN_LEVEL', levelId: 'cs-000001' });
  const loadToken = openRes.state.loadToken;
  return reduce(openRes.state, {
    type: 'PACK_LOADED',
    loadToken,
    level: LEVEL_1,
    difficulty: 'easy'
  }).state;
}

describe('application/router', () => {
  it('parses and serializes hash routes cleanly', () => {
    expect(parseHash('')).toEqual({ view: 'home' });
    expect(parseHash('#/')).toEqual({ view: 'home' });
    expect(parseHash('#/levels')).toEqual({ view: 'levels' });
    expect(parseHash('#/play/cs-000001')).toEqual({ view: 'play', levelId: 'cs-000001' });
    expect(parseHash('#/unknown')).toEqual({ view: 'home' });
    expect(toHash({ view: 'home' })).toBe('#/');
    expect(toHash({ view: 'levels' })).toBe('#/levels');
    expect(toHash({ view: 'play', levelId: 'cs-000001' })).toBe('#/play/cs-000001');
  });
});

describe('application/reducer', () => {
  it('handles notes -> formal digit -> undo restoring notes (T02)', () => {
    let state = bootPlayingState();
    state = reduce(state, { type: 'SELECT', cell: 2 }).state;
    state = reduce(state, { type: 'TOGGLE_NOTES' }).state;
    expect(state.session.pencil).toBe(true);

    state = reduce(state, { type: 'DIGIT', digit: 2 }).state;
    state = reduce(state, { type: 'DIGIT', digit: 7 }).state;
    expect(state.session.attempt?.notes[2]).toBe(digitBit(2) | digitBit(7));

    state = reduce(state, { type: 'TOGGLE_NOTES' }).state;
    const digitRes = reduce(state, { type: 'DIGIT', digit: 7 });
    state = digitRes.state;
    expect(state.session.attempt?.entries[2]).toBe('7');
    expect(state.session.attempt?.notes[2]).toBe(0);
    expect(digitRes.effects.some((e) => e.type === 'COMMIT_MOVE')).toBe(true);

    const undoRes = reduce(state, { type: 'UNDO' });
    state = undoRes.state;
    expect(state.session.attempt?.entries[2]).toBe('0');
    expect(state.session.attempt?.notes[2]).toBe(digitBit(2) | digitBit(7));
  });

  it('protects givens, ignores duplicate same-digit writes, and enforces selection feedback', () => {
    let state = bootPlayingState();
    const noSel = reduce(state, { type: 'DIGIT', digit: 3 });
    expect(noSel.state.feedback?.key).toBe('pickSquareFirst');

    state = reduce(state, { type: 'SELECT', cell: 0 }).state; // given = 4
    const onGiven = reduce(state, { type: 'DIGIT', digit: 9 });
    expect(onGiven.state.feedback?.key).toBe('fixedNumber');
    expect(onGiven.effects).toEqual([]);

    state = reduce(state, { type: 'SELECT', cell: 2 }).state;
    state = reduce(state, { type: 'DIGIT', digit: 3 }).state;
    const revBefore = state.session.attempt?.boardRevision;
    const sameAgain = reduce(state, { type: 'DIGIT', digit: 3 });
    expect(sameAgain.state.session.attempt?.boardRevision).toBe(revBefore);
    expect(sameAgain.effects).toEqual([]);

    const erased = reduce(state, { type: 'ERASE' });
    expect(erased.state.session.attempt?.entries[2]).toBe('0');
  });

  it('invalidates stale hints on edit and guards Fill One against double click (T03, T05)', () => {
    let state = bootPlayingState();
    state = reduce(state, { type: 'HINT' }).state;
    expect(state.session.hint?.stage).toBe(0);
    state = reduce(state, { type: 'HINT_EXPLAIN' }).state;
    expect(state.session.hint?.stage).toBe(1);

    // Edit board manually -> hint immediately invalidated
    state = reduce(state, { type: 'SELECT', cell: 13 }).state;
    state = reduce(state, { type: 'DIGIT', digit: 6 }).state;
    expect(state.session.hint).toBeNull();

    // Request hint again, explain, Fill One -> fills the proved cell, clears hint so second Fill One is no-op
    state = reduce(state, { type: 'HINT' }).state;
    state = reduce(state, { type: 'HINT_EXPLAIN' }).state;
    const hintRes = state.session.hint?.result;
    expect(hintRes?.kind).toBe('proof');
    const lastStep = hintRes?.kind === 'proof' ? hintRes.steps[hintRes.steps.length - 1] : null;
    expect(lastStep?.kind).toBe('place');
    const targetCell = lastStep?.kind === 'place' ? lastStep.move.cell : -1;
    const targetDigit = lastStep?.kind === 'place' ? lastStep.move.digit : -1;

    const fill1 = reduce(state, { type: 'HINT_FILL_ONE' });
    expect(fill1.state.session.attempt?.entries[targetCell]).toBe(String(targetDigit));
    expect(fill1.state.session.hint).toBeNull();
    const fill2 = reduce(fill1.state, { type: 'HINT_FILL_ONE' });
    expect(fill2.effects).toEqual([]);
  });

  it('enters settling on final valid cell and commits win once, then transitions to won (T05)', () => {
    let state = bootPlayingState();
    // Fill all empty cells except cell 2
    for (let i = 0; i < 81; i++) {
      if (E1_GIVENS[i] === '0' && i !== 2) {
        state = reduce(state, { type: 'SELECT', cell: i }).state;
        state = reduce(state, { type: 'DIGIT', digit: Number(E1_SOLUTION[i]) }).state;
      }
    }
    state = reduce(state, { type: 'SELECT', cell: 2 }).state;
    const winMove = reduce(state, { type: 'DIGIT', digit: 3 });
    expect(winMove.state.session.phase).toBe('settling');
    expect(winMove.effects.some((e) => e.type === 'COMMIT_WIN')).toBe(true);

    // Duplicate input during settling is ignored
    const dup = reduce(winMove.state, { type: 'DIGIT', digit: 5 });
    expect(dup.effects).toEqual([]);

    // Commit win completes
    const committed = reduce(winMove.state, {
      type: 'STORAGE_COMMIT_OK',
      levelId: 'cs-000001',
      attemptId: winMove.state.session.attempt?.attemptId ?? '',
      record: {
        schema: 1,
        id: 'cs-000001',
        givens: E1_GIVENS,
        rev: 50,
        firstWinSeq: 50,
        lastWinSeq: 50,
        active: null
      },
      isWin: true
    });
    expect(committed.state.session.phase).toBe('won');
    expect(committed.state.progress.totalDone).toBe(1);
    expect(committed.state.progress.levels.get('cs-000002')?.unlocked).toBe(true);
  });

  it('ignores stale PACK_LOADED with outdated loadToken (T08)', () => {
    let state = bootPlayingState();
    const oldToken = state.loadToken;
    state = reduce(state, { type: 'OPEN_LEVEL', levelId: 'cs-000001' }).state;
    const stale = reduce(state, {
      type: 'PACK_LOADED',
      loadToken: oldToken,
      level: LEVEL_1,
      difficulty: 'easy'
    });
    expect(stale.state.session.phase).toBe('loading');
  });

  it('handles restart confirmation preserving stars and tutorial flow', () => {
    let state = bootPlayingState();
    state = reduce(state, { type: 'SELECT', cell: 2 }).state;
    state = reduce(state, { type: 'DIGIT', digit: 3 }).state;
    state = reduce(state, { type: 'RESTART_REQUEST' }).state;
    expect(state.modal).toBe('restart');
    state = reduce(state, { type: 'RESTART_CANCEL' }).state;
    expect(state.modal).toBeNull();
    expect(state.session.attempt?.entries[2]).toBe('3');

    state = reduce(state, { type: 'RESTART_REQUEST' }).state;
    const confirmed = reduce(state, { type: 'RESTART_CONFIRM' });
    expect(confirmed.state.modal).toBeNull();
    expect(confirmed.state.session.attempt?.entries[2]).toBe('0');
    expect(confirmed.state.session.undo).toEqual([]);
  });

  it('covers locked level feedback, unknown level redirect, tutorial, settings, theme, and conflict recovery', () => {
    let state = bootPlayingState();

    // Locked level
    const locked = reduce(state, { type: 'OPEN_LEVEL', levelId: 'cs-000002' });
    expect(locked.state.feedback?.key).toBe('lockedLevel');

    // Unknown level redirects to levels
    const unknown = reduce(state, { type: 'OPEN_LEVEL', levelId: 'cs-nonexistent' });
    expect(unknown.state.route).toEqual({ view: 'levels' });

    // Tutorial flow
    state = reduce(state, { type: 'OPEN_SETTINGS' }).state;
    expect(state.modal).toBe('settings');
    state = reduce(state, { type: 'SET_THEME', theme: 'dark' }).state;
    expect(state.prefs.theme).toBe('dark');
    state = reduce(state, { type: 'TUTORIAL_START' }).state;
    expect(state.tutorialStep).toBe(1);
    state = reduce(state, { type: 'TUTORIAL_NEXT' }).state;
    expect(state.tutorialStep).toBe(2);
    state = reduce(state, { type: 'TUTORIAL_COMPLETE' }).state;
    expect(state.tutorialStep).toBe(0);
    expect(state.prefs.tutorialSeen).toBe(true);

    // Mistake -> Hint -> Clear It
    state = reduce(state, { type: 'SELECT', cell: 79 }).state;
    state = reduce(state, { type: 'DIGIT', digit: 5 }).state; // wrong non-duplicate
    state = reduce(state, { type: 'HINT' }).state;
    expect(state.session.hint?.result).toEqual({ kind: 'mistake', cell: 79 });
    const cleared = reduce(state, { type: 'HINT_CLEAR_IT' });
    expect(cleared.state.session.attempt?.entries[79]).toBe('0');

    // Hint dismiss & toggle
    state = reduce(cleared.state, { type: 'HINT' }).state;
    state = reduce(state, { type: 'HINT_DISMISS' }).state;
    expect(state.session.hint).toBeNull();

    // Conflict -> Keep Playing Here vs Load Saved Game
    state = reduce(state, { type: 'STORAGE_COMMIT_CONFLICT', levelId: 'cs-000001' }).state;
    expect(state.modal).toBe('conflict');
    const keep = reduce(state, { type: 'CONFLICT_KEEP_PLAYING' }).state;
    expect(keep.storageBanner).toBe('temporary');

    const loaded = reduce(state, {
      type: 'CONFLICT_LOAD_SAVED',
      record: {
        schema: 1,
        id: 'cs-000001',
        givens: E1_GIVENS,
        rev: 3,
        firstWinSeq: null,
        lastWinSeq: null,
        active: { attemptId: 'att-other', entries: '003' + '0'.repeat(78), notes: Array(81).fill(0), lastPlayedSeq: 3 }
      }
    }).state;
    expect(loaded.session.attempt?.entries[2]).toBe('3');
    expect(loaded.storageBanner).toBe('none');

    // Temporary win, boot timeout, version change, nav, pack load error
    const tempWin = reduce(loaded, { type: 'STORAGE_COMMIT_TEMP', levelId: 'cs-000001', isWin: true }).state;
    expect(tempWin.session.phase).toBe('won');
    expect(tempWin.lastWinTemporary).toBe(true);
    expect(reduce(loaded, { type: 'STORAGE_BOOT_TIMEOUT' }).state.bootTimedOut).toBe(true);
    expect(reduce(loaded, { type: 'STORAGE_BOOT_TEMPORARY' }).state.storageBanner).toBe('temporary');
    expect(reduce(loaded, { type: 'STORAGE_VERSION_CHANGE' }).state.storageBanner).toBe('versionchange');
    expect(reduce(loaded, { type: 'SELECT_DIFFICULTY', difficulty: 'hard' }).state.selectedDifficulty).toBe('hard');
    expect(reduce(loaded, { type: 'CLOSE_MODAL' }).state.modal).toBeNull();
    expect(reduce(loaded, { type: 'DISMISS_FEEDBACK' }).state.feedback).toBeNull();
    expect(reduce(loaded, { type: 'PACK_LOAD_ERROR', loadToken: loaded.loadToken, message: 'fail' }).state.session.phase).toBe('loadError');
    expect(reduce(loaded, { type: 'NAVIGATE', route: { view: 'levels' } }).state.route).toEqual({ view: 'levels' });
    expect(reduce(loaded, { type: 'NAVIGATE', route: { view: 'play', levelId: 'cs-000001' } }).state.route).toEqual({ view: 'play', levelId: 'cs-000001' });

    // Pencil on filled cell -> emptyForNotes, Erase on empty/given -> no-op, Undo on empty -> no-op
    let pState = bootPlayingState();
    pState = reduce(pState, { type: 'SELECT', cell: 2 }).state;
    pState = reduce(pState, { type: 'ERASE' }).state;
    pState = reduce(pState, { type: 'UNDO' }).state;
    pState = reduce(pState, { type: 'DIGIT', digit: 3 }).state;
    pState = reduce(pState, { type: 'TOGGLE_NOTES' }).state;
    expect(reduce(pState, { type: 'DIGIT', digit: 4 }).state.feedback?.key).toBe('emptyForNotes');

    // Hint toggle off and tutorial skip
    pState = reduce(pState, { type: 'HINT' }).state;
    pState = reduce(pState, { type: 'HINT' }).state;
    expect(pState.session.hint).toBeNull();
    pState = reduce(pState, { type: 'TUTORIAL_SKIP' }).state;
    expect(pState.tutorialStep).toBe(0);

    // Full board with error stays in playing with fullWithErrors
    let errBoard = bootPlayingState();
    for (let i = 0; i < 81; i++) {
      if (E1_GIVENS[i] === '0' && i !== 2) {
        errBoard = reduce(errBoard, { type: 'SELECT', cell: i }).state;
        errBoard = reduce(errBoard, { type: 'DIGIT', digit: Number(E1_SOLUTION[i]) }).state;
      }
    }
    errBoard = reduce(errBoard, { type: 'SELECT', cell: 2 }).state;
    errBoard = reduce(errBoard, { type: 'DIGIT', digit: 4 }).state; // wrong digit (conflict with col/row)
    expect(errBoard.session.phase).toBe('playing');
    expect(errBoard.feedback?.key).toBe('fullWithErrors');

    // Conflict load null record & restart in temporary mode
    const nullLoad = reduce(errBoard, { type: 'CONFLICT_LOAD_SAVED', record: null }).state;
    expect(nullLoad.session.attempt?.entries).toBe('0'.repeat(81));
    const tempState = reduce(nullLoad, { type: 'STORAGE_BOOT_TEMPORARY' }).state;
    expect(reduce(tempState, { type: 'RESTART_CONFIRM' }).effects).toEqual([]);

    // Exercise guard branches cleanly
    const idle = createInitialState(CATALOG, 'dark');
    expect(reduce(idle, { type: 'TOGGLE_NOTES' }).state.session.pencil).toBe(false);
    expect(reduce(idle, { type: 'ERASE' }).effects).toEqual([]);
    expect(reduce(idle, { type: 'HINT' }).state.session.hint).toBeNull();
    expect(reduce(idle, { type: 'HINT_EXPLAIN' }).state.session.hint).toBeNull();
    expect(reduce(idle, { type: 'HINT_FILL_ONE' }).effects).toEqual([]);
    expect(reduce(idle, { type: 'RESTART_CONFIRM' }).effects).toEqual([]);
    expect(reduce(idle, { type: 'CONFLICT_LOAD_SAVED', record: null }).state.modal).toBeNull();
    expect(reduce(idle, { type: 'PACK_LOAD_ERROR', loadToken: 999, message: 'stale' }).state.session.phase).toBe('idle');

    // Boot with futureIds and resume existing active record
    const withFuture = reduce(idle, {
      type: 'STORAGE_BOOT_OK',
      records: new Map([
        [
          'cs-000001',
          {
            schema: 1,
            id: 'cs-000001',
            givens: E1_GIVENS,
            rev: 2,
            firstWinSeq: 1,
            lastWinSeq: 1,
            active: { attemptId: 'att-resumed', entries: '003' + '0'.repeat(78), notes: Array(81).fill(0), lastPlayedSeq: 2 }
          }
        ]
      ]),
      prefs: { schema: 1, theme: null, tutorialSeen: false },
      corruptIds: [],
      futureIds: ['cs-future']
    }).state;
    expect(withFuture.storageBanner).toBe('future');
    const reopened = reduce(withFuture, { type: 'OPEN_LEVEL', levelId: 'cs-000001' }).state;
    const resumed = reduce(reopened, { type: 'PACK_LOADED', loadToken: reopened.loadToken, level: LEVEL_1, difficulty: 'easy' }).state;
    expect(resumed.session.attempt?.attemptId).toBe('att-resumed');
    expect(resumed.tutorialStep).toBe(1);
    const t2 = reduce(resumed, { type: 'TUTORIAL_NEXT' }).state;
    expect(reduce(t2, { type: 'TUTORIAL_NEXT' }).state.tutorialStep).toBe(0);

    // Hint stage 0 Fill One blocked, Erase on given blocked, non-win temp commit & stale ok commit
    const hinted = reduce(resumed, { type: 'HINT' }).state;
    expect(reduce(hinted, { type: 'HINT_FILL_ONE' }).effects).toEqual([]);
    expect(reduce(hinted, { type: 'HINT_CLEAR_IT' }).effects).toEqual([]);
    const selGiven = reduce(resumed, { type: 'SELECT', cell: 0 }).state;
    expect(reduce(selGiven, { type: 'ERASE' }).effects).toEqual([]);
    expect(reduce(resumed, { type: 'STORAGE_COMMIT_TEMP', levelId: 'cs-000001', isWin: false }).state.session.save).toBe('temporary');
    expect(
      reduce(resumed, {
        type: 'STORAGE_COMMIT_OK',
        levelId: 'cs-000001',
        attemptId: 'stale-att',
        record: { schema: 1, id: 'cs-000001', givens: E1_GIVENS, rev: 3, firstWinSeq: 1, lastWinSeq: 1, active: null },
        isWin: false
      }).state.session.save
    ).toBe('clean');
  });
});
