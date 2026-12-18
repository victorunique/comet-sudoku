import type {
  Catalog,
  ContinueTarget,
  Difficulty,
  DifficultyProgress,
  LevelId,
  LevelRecordV1,
  LevelStatus,
  PackRef,
  ProgressSummary,
  ResolvedLevelProgress
} from './types.js';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

interface RawEntryWithPack {
  id: LevelId;
  ordinal: number;
  givens: string;
  packRef: PackRef;
}

function collectByDifficulty(catalog: Catalog): Record<Difficulty, RawEntryWithPack[]> {
  const grouped: Record<Difficulty, RawEntryWithPack[]> = { easy: [], medium: [], hard: [] };
  for (const pack of catalog.packs) {
    for (const entry of pack.entries) {
      grouped[pack.difficulty].push({ ...entry, packRef: pack });
    }
  }
  for (const diff of DIFFICULTIES) {
    grouped[diff].sort((a, b) => a.ordinal - b.ordinal);
  }
  return grouped;
}

function computeStatus(unlocked: boolean, completed: boolean, hasActive: boolean): LevelStatus {
  if (!unlocked) return 'locked';
  if (completed && hasActive) return 'replaying';
  if (completed) return 'completed';
  if (hasActive) return 'in_progress';
  return 'ready';
}

function resolveSingleLevel(
  difficulty: Difficulty,
  item: RawEntryWithPack,
  prev: ResolvedLevelProgress | null,
  nextId: LevelId | null,
  rec: LevelRecordV1 | undefined
): ResolvedLevelProgress {
  const completed = rec !== undefined && rec.firstWinSeq !== null;
  const hasActive = rec !== undefined && rec.active !== null;
  const unlocked = prev === null || completed || prev.completed;
  return {
    id: item.id,
    difficulty,
    ordinal: item.ordinal,
    givens: item.givens,
    packRef: item.packRef,
    unlocked,
    completed,
    hasActive,
    status: computeStatus(unlocked, completed, hasActive),
    prerequisiteId: prev ? prev.id : null,
    prerequisiteOrdinal: prev ? prev.ordinal : null,
    nextLevelId: nextId
  };
}

function buildDifficultyProgress(
  difficulty: Difficulty,
  entries: RawEntryWithPack[],
  records: ReadonlyMap<LevelId, LevelRecordV1>
): DifficultyProgress {
  const levels: ResolvedLevelProgress[] = [];
  let done = 0;
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    if (!item) continue;
    const prev = levels[i - 1] ?? null;
    const nextId = entries[i + 1]?.id ?? null;
    const resolved = resolveSingleLevel(difficulty, item, prev, nextId, records.get(item.id));
    if (resolved.completed) done++;
    levels.push(resolved);
  }
  const firstUnfinished = levels.find((l) => l.unlocked && !l.completed);
  return {
    difficulty,
    done,
    total: levels.length,
    levels,
    recommendedLevelId: firstUnfinished ? firstUnfinished.id : null
  };
}

function findLatestActive(
  levels: ReadonlyMap<LevelId, ResolvedLevelProgress>,
  records: ReadonlyMap<LevelId, LevelRecordV1>
): LevelId | null {
  let bestId: LevelId | null = null;
  let bestSeq = -1;
  for (const [id, lv] of levels) {
    if (!lv.unlocked) continue;
    const active = records.get(id)?.active;
    if (active && active.lastPlayedSeq > bestSeq) {
      bestSeq = active.lastPlayedSeq;
      bestId = id;
    }
  }
  return bestId;
}

function findLastWonDifficulty(
  levels: ReadonlyMap<LevelId, ResolvedLevelProgress>,
  records: ReadonlyMap<LevelId, LevelRecordV1>
): Difficulty | null {
  let bestDiff: Difficulty | null = null;
  let bestSeq = -1;
  for (const [id, lv] of levels) {
    const winSeq = records.get(id)?.lastWinSeq ?? null;
    if (winSeq !== null && winSeq > bestSeq) {
      bestSeq = winSeq;
      bestDiff = lv.difficulty;
    }
  }
  return bestDiff;
}

function computeContinueTarget(
  byDifficulty: Record<Difficulty, DifficultyProgress>,
  levels: ReadonlyMap<LevelId, ResolvedLevelProgress>,
  records: ReadonlyMap<LevelId, LevelRecordV1>
): ContinueTarget {
  const latestActive = findLatestActive(levels, records);
  if (latestActive !== null) return { kind: 'play', levelId: latestActive, isContinue: true };
  const lastWonDiff = findLastWonDifficulty(levels, records);
  if (lastWonDiff !== null) {
    const recId = byDifficulty[lastWonDiff].recommendedLevelId;
    return recId !== null ? { kind: 'play', levelId: recId, isContinue: false } : { kind: 'levels' };
  }
  const easyFirst = byDifficulty.easy.levels[0]?.id ?? null;
  return easyFirst !== null ? { kind: 'play', levelId: easyFirst, isContinue: false } : { kind: 'levels' };
}

export function deriveProgress(
  catalog: Catalog,
  records: ReadonlyMap<LevelId, LevelRecordV1>
): ProgressSummary {
  const grouped = collectByDifficulty(catalog);
  const byDifficulty: Record<Difficulty, DifficultyProgress> = {
    easy: buildDifficultyProgress('easy', grouped.easy, records),
    medium: buildDifficultyProgress('medium', grouped.medium, records),
    hard: buildDifficultyProgress('hard', grouped.hard, records)
  };
  const levels = new Map<LevelId, ResolvedLevelProgress>();
  let totalDone = 0;
  let totalCount = 0;
  for (const diff of DIFFICULTIES) {
    const dp = byDifficulty[diff];
    totalDone += dp.done;
    totalCount += dp.total;
    for (const lv of dp.levels) levels.set(lv.id, lv);
  }
  return {
    totalDone,
    totalCount,
    allComplete: totalCount > 0 && totalDone === totalCount,
    byDifficulty,
    levels,
    continueTarget: computeContinueTarget(byDifficulty, levels, records)
  };
}
