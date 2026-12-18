export type Difficulty = 'easy' | 'medium' | 'hard';
export type LevelId = string;
export type Grid = string;

export interface SourceLevel {
  id: LevelId;
  ordinal: number;
  givens: Grid;
  sourceRef: string;
}

export interface SourcePack {
  schema: 1;
  packId: string;
  packVersion: number;
  difficulty: Difficulty;
  levels: SourceLevel[];
}

export interface CatalogEntry {
  id: LevelId;
  ordinal: number;
  givens: Grid;
}

export interface PackRef {
  packId: string;
  packVersion: number;
  difficulty: Difficulty;
  url: string;
  entries: CatalogEntry[];
}

export interface Catalog {
  schema: 1;
  catalogVersion: string;
  releaseId: string;
  packs: PackRef[];
}

export interface RuntimeLevel {
  id: LevelId;
  ordinal: number;
  givens: Grid;
  solution: Grid;
}

export interface RuntimePack {
  schema: 1;
  packId: string;
  packVersion: number;
  difficulty: Difficulty;
  levels: RuntimeLevel[];
}

export type UnitKind = 'row' | 'column' | 'box';

export interface Unit {
  kind: UnitKind;
  index: number;
}

export interface UnitDef extends Unit {
  cells: readonly number[];
}

export interface Move {
  cell: number;
  digit: number;
}

export type PlaceRule = 'full' | 'naked' | 'hidden';
export type RemoveRule = 'pointing' | 'claiming' | 'pair';
export type LogicRule = PlaceRule | RemoveRule;

export type ProofStep =
  | {
      kind: 'place';
      rule: PlaceRule;
      evidence: number[];
      units: Unit[];
      move: Move;
    }
  | {
      kind: 'remove';
      rule: RemoveRule;
      evidence: number[];
      units: Unit[];
      removals: Move[];
    };

export type HintResult =
  | { kind: 'conflict'; cells: number[]; units: Unit[] }
  | { kind: 'mistake'; cell: number }
  | { kind: 'proof'; steps: ProofStep[] }
  | { kind: 'unavailable'; reason: 'stalled' | 'invalid' };

export interface ConflictInfo {
  cells: number[];
  units: Unit[];
}

export interface BoardInspection {
  values: number[];
  conflicts: ConflictInfo;
  emptyCount: number;
  isComplete: boolean;
  isValidComplete: boolean;
}

export interface ActiveAttemptRecord {
  attemptId: string;
  entries: Grid;
  notes: number[];
  lastPlayedSeq: number;
}

export interface LevelRecordV1 {
  schema: 1;
  id: LevelId;
  givens: Grid;
  rev: number;
  firstWinSeq: number | null;
  lastWinSeq: number | null;
  active: ActiveAttemptRecord | null;
}

export interface PreferencesV1 {
  schema: 1;
  theme: 'light' | 'dark' | null;
  tutorialSeen: boolean;
}

export type LevelStatus = 'locked' | 'ready' | 'in_progress' | 'completed' | 'replaying';

export interface ResolvedLevelProgress {
  id: LevelId;
  difficulty: Difficulty;
  ordinal: number;
  givens: Grid;
  packRef: PackRef;
  unlocked: boolean;
  completed: boolean;
  hasActive: boolean;
  status: LevelStatus;
  prerequisiteId: LevelId | null;
  prerequisiteOrdinal: number | null;
  nextLevelId: LevelId | null;
}

export interface DifficultyProgress {
  difficulty: Difficulty;
  done: number;
  total: number;
  levels: ResolvedLevelProgress[];
  recommendedLevelId: LevelId | null;
}

export type ContinueTarget =
  | { kind: 'play'; levelId: LevelId; isContinue: boolean }
  | { kind: 'levels' };

export interface ProgressSummary {
  totalDone: number;
  totalCount: number;
  allComplete: boolean;
  byDifficulty: Record<Difficulty, DifficultyProgress>;
  levels: Map<LevelId, ResolvedLevelProgress>;
  continueTarget: ContinueTarget;
}
