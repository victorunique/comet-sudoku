import type {
  BoardInspection,
  Catalog,
  Difficulty,
  Grid,
  HintResult,
  LevelId,
  LevelRecordV1,
  PackRef,
  PreferencesV1,
  ProgressSummary,
  RuntimeLevel
} from '../domain/types.js';

export type Route =
  | { view: 'home' }
  | { view: 'levels' }
  | { view: 'play'; levelId: LevelId };

export interface Edit {
  cell: number;
  beforeValue: number;
  beforeNotes: number;
}

export interface Attempt {
  attemptId: string;
  levelId: LevelId;
  entries: Grid;
  notes: number[];
  boardRevision: number;
}

export interface HintSession {
  attemptId: string;
  revision: number;
  originalSelected: number | null;
  result: HintResult;
  stage: number;
}

export type SessionPhase = 'idle' | 'loading' | 'playing' | 'settling' | 'won' | 'loadError';
export type SaveState = 'clean' | 'pending' | 'temporary' | 'conflict';
export type ModalKind = 'settings' | 'restart' | 'conflict' | 'corrupt' | null;

export interface FeedbackMessage {
  key:
    | 'pickSquareFirst'
    | 'fixedNumber'
    | 'emptyForNotes'
    | 'fullWithErrors'
    | 'lockedLevel'
    | 'filledHint'
    | 'clearedMistake';
  text?: string;
  levelName?: string;
  digit?: number;
}

export interface Session {
  phase: SessionPhase;
  level: RuntimeLevel | null;
  difficulty: Difficulty | null;
  attempt: Attempt | null;
  inspection: BoardInspection | null;
  selected: number | null;
  pencil: boolean;
  undo: Edit[];
  hint: HintSession | null;
  save: SaveState;
  wasAlreadyCompleted: boolean;
  loadError: string | null;
}

export interface AppState {
  bootStatus: 'booting' | 'ready' | 'bootError';
  bootTimedOut: boolean;
  catalog: Catalog;
  records: Map<LevelId, LevelRecordV1>;
  corruptIds: Set<LevelId>;
  futureIds: Set<LevelId>;
  prefs: PreferencesV1;
  systemTheme: 'light' | 'dark';
  route: Route;
  originView: 'home' | 'levels';
  selectedDifficulty: Difficulty;
  loadToken: number;
  session: Session;
  tutorialStep: 0 | 1 | 2;
  modal: ModalKind;
  feedback: FeedbackMessage | null;
  storageBanner: 'none' | 'temporary' | 'conflict' | 'future' | 'versionchange';
  lastWinTemporary: boolean;
}

export type LevelCommitChange =
  | { kind: 'move'; id: LevelId; givens: Grid; attemptId: string; entries: Grid; notes: number[] }
  | { kind: 'restart'; id: LevelId; givens: Grid; attemptId: string }
  | { kind: 'win'; id: LevelId; givens: Grid; attemptId: string };

export type Effect =
  | { type: 'LOAD_PACK'; loadToken: number; packRef: PackRef; levelId: LevelId; difficulty: Difficulty }
  | { type: 'COMMIT_MOVE'; change: LevelCommitChange; expectedRev: number }
  | { type: 'COMMIT_WIN'; change: LevelCommitChange; expectedRev: number }
  | { type: 'SAVE_PREFS'; patch: Partial<Pick<PreferencesV1, 'theme' | 'tutorialSeen'>> }
  | { type: 'RELOAD_LEVEL_RECORD'; levelId: LevelId }
  | { type: 'SYNC_HASH'; route: Route };

export type Command =
  | {
      type: 'STORAGE_BOOT_OK';
      records: Map<LevelId, LevelRecordV1>;
      prefs: PreferencesV1;
      corruptIds: LevelId[];
      futureIds: LevelId[];
    }
  | { type: 'STORAGE_BOOT_TIMEOUT' }
  | { type: 'STORAGE_BOOT_TEMPORARY' }
  | { type: 'NAVIGATE'; route: Route; from?: 'home' | 'levels' }
  | { type: 'SELECT_DIFFICULTY'; difficulty: Difficulty }
  | { type: 'OPEN_LEVEL'; levelId: LevelId; from?: 'home' | 'levels' }
  | { type: 'PACK_LOADED'; loadToken: number; level: RuntimeLevel; difficulty: Difficulty }
  | { type: 'PACK_LOAD_ERROR'; loadToken: number; message: string }
  | { type: 'SELECT'; cell: number }
  | { type: 'DIGIT'; digit: number }
  | { type: 'ERASE' }
  | { type: 'UNDO' }
  | { type: 'TOGGLE_NOTES' }
  | { type: 'HINT' }
  | { type: 'HINT_EXPLAIN' }
  | { type: 'HINT_NEXT' }
  | { type: 'HINT_FILL_ONE' }
  | { type: 'HINT_CLEAR_IT' }
  | { type: 'HINT_DISMISS' }
  | { type: 'RESTART_REQUEST' }
  | { type: 'RESTART_CANCEL' }
  | { type: 'RESTART_CONFIRM' }
  | { type: 'OPEN_SETTINGS' }
  | { type: 'CLOSE_MODAL' }
  | { type: 'SET_THEME'; theme: 'light' | 'dark' }
  | { type: 'TUTORIAL_START' }
  | { type: 'TUTORIAL_NEXT' }
  | { type: 'TUTORIAL_SKIP' }
  | { type: 'TUTORIAL_COMPLETE' }
  | {
      type: 'STORAGE_COMMIT_OK';
      levelId: LevelId;
      attemptId: string;
      record: LevelRecordV1;
      isWin: boolean;
    }
  | { type: 'STORAGE_COMMIT_CONFLICT'; levelId: LevelId }
  | { type: 'STORAGE_COMMIT_TEMP'; levelId: LevelId; isWin: boolean }
  | { type: 'CONFLICT_LOAD_SAVED'; record: LevelRecordV1 | null }
  | { type: 'CONFLICT_KEEP_PLAYING' }
  | { type: 'STORAGE_VERSION_CHANGE' }
  | { type: 'DISMISS_FEEDBACK' };

export interface ReduceResult {
  state: AppState & { progress: ProgressSummary };
  effects: Effect[];
}
