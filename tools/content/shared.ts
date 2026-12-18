import { mergeBoard } from '../../src/domain/board.js';
import { planHint, solveWithTechniques } from '../../src/domain/hints.js';
import { verifyProofSteps } from '../../src/domain/proof-verifier.js';
import { countSolutions } from '../../src/domain/uniqueness.js';
import { ROW_UNITS } from '../../src/domain/units.js';
import type { Difficulty, Grid } from '../../src/domain/types.js';

export interface ContentManifest {
  schema: 1;
  catalogVersion: string;
  releaseId: string;
  expectedCounts?: Record<Difficulty, number>;
  packs: string[];
}

export interface BaselineEntry {
  id: string;
  difficulty: Difficulty;
  ordinal: number;
  givens: Grid;
}

export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = tmp;
  }
  return arr;
}

export function countGivens(grid: Grid): number {
  let n = 0;
  for (let i = 0; i < 81; i++) {
    if (grid[i] !== '0') n++;
  }
  return n;
}

export function hasSingleEmptyRow(grid: Grid): boolean {
  return ROW_UNITS.some((row) => row.cells.filter((c) => grid[c] === '0').length === 1);
}

export function canonicalRelabel(grid: Grid): string {
  const map = new Map<string, string>();
  let next = 1;
  let out = '';
  for (let i = 0; i < 81; i++) {
    const ch = grid[i] ?? '0';
    if (ch === '0') {
      out += '0';
      continue;
    }
    let mapped = map.get(ch);
    if (!mapped) {
      mapped = String(next++);
      map.set(ch, mapped);
    }
    out += mapped;
  }
  return out;
}

export const GIVENS_RANGE: Record<Difficulty, readonly [number, number]> = {
  easy: [42, 54],
  medium: [33, 41],
  hard: [26, 32]
};

function checkHardGrade(grid: Grid): boolean {
  if (solveWithTechniques(grid, 'medium').solved) return false;
  const hard = solveWithTechniques(grid, 'hard');
  const hasElim =
    hard.usedRules.has('pointing') || hard.usedRules.has('claiming') || hard.usedRules.has('pair');
  return hard.solved && hasElim;
}

export function checkDifficultyGrade(grid: Grid, target: Difficulty): boolean {
  const givens = countGivens(grid);
  const [minG, maxG] = GIVENS_RANGE[target];
  if (givens < minG || givens > maxG) return false;
  if (target === 'easy') return solveWithTechniques(grid, 'easy').solved;
  if (target === 'medium') {
    if (solveWithTechniques(grid, 'easy').solved) return false;
    const med = solveWithTechniques(grid, 'medium');
    return med.solved && med.usedRules.has('hidden');
  }
  return checkHardGrade(grid);
}

export function verifyRandomTrajectories(
  givens: Grid,
  solution: Grid,
  difficulty: Difficulty,
  seedCount = 10
): string | null {
  const emptyIndices: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (givens[i] === '0') emptyIndices.push(i);
  }
  for (let seed = 0; seed < seedCount; seed++) {
    const order = shuffleWithRng(emptyIndices, makeRng((seed + 1) * 9973));
    const entries = Array.from({ length: 81 }, () => '0');
    for (const idx of order) {
      const hint = planHint(givens, entries.join(''), { difficulty, solution }, null);
      if (hint.kind !== 'proof') return `Seed ${seed} stalled at cell ${idx}`;
      const check = verifyProofSteps(mergeBoard(givens, entries.join('')), hint.steps);
      if (!check.valid) return `Seed ${seed} invalid proof: ${check.reason ?? 'unknown'}`;
      entries[idx] = solution[idx] ?? '0';
    }
  }
  return null;
}

export function verifySinglePuzzle(
  givens: Grid,
  difficulty: Difficulty,
  ordinal: number,
  seedCount = 10
): { ok: true; solution: Grid } | { ok: false; error: string } {
  const uniq = countSolutions(givens);
  if (uniq.timedOut || uniq.count !== 1 || !uniq.solution) {
    return { ok: false, error: `Not unique (count=${uniq.count}, timedOut=${String(uniq.timedOut)})` };
  }
  if (difficulty === 'easy' && ordinal <= 3 && !hasSingleEmptyRow(givens)) {
    return { ok: false, error: 'Easy 1-3 must have a row missing exactly 1 digit' };
  }
  if (!checkDifficultyGrade(givens, difficulty)) {
    return { ok: false, error: `Failed ${difficulty} grading or givens range (${countGivens(givens)})` };
  }
  const trajErr = verifyRandomTrajectories(givens, uniq.solution, difficulty, seedCount);
  if (trajErr) return { ok: false, error: trajErr };
  return { ok: true, solution: uniq.solution };
}
