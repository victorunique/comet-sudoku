import type { Difficulty, Grid, HintResult, LogicRule, Move, ProofStep } from './types.js';
import { computeCandidates, findConflicts, mergeBoard } from './board.js';
import {
  findFullHouse,
  findHiddenSingle,
  findLockedCandidates,
  findNakedPair,
  findNakedSingle
} from './techniques.js';
import { digitBit, readNum } from './units.js';
import { verifyProofSteps } from './proof-verifier.js';

export interface ControlledLevel {
  difficulty: Difficulty;
  solution: Grid;
}

export interface TechniqueSolveResult {
  solved: boolean;
  steps: ProofStep[];
  usedRules: Set<LogicRule>;
}

function findPlacementStep(
  values: readonly number[],
  candidates: readonly number[],
  difficulty: Difficulty,
  selected: number | null
): ProofStep | null {
  const full = findFullHouse(values, candidates, selected);
  if (full) return full;
  const naked = findNakedSingle(values, candidates, selected);
  if (naked) return naked;
  if (difficulty === 'easy') return null;
  return findHiddenSingle(candidates, selected);
}

function findRemovalStep(
  candidates: readonly number[],
  difficulty: Difficulty,
  selected: number | null
): ProofStep | null {
  if (difficulty !== 'hard') return null;
  const locked = findLockedCandidates(candidates, selected);
  if (locked) return locked;
  return findNakedPair(candidates, selected);
}

function applyRemovalsChecked(candidates: number[], removals: readonly Move[], solution: Grid | null): boolean {
  for (const rem of removals) {
    if (solution !== null && Number(solution[rem.cell]) === rem.digit) return false;
    const bit = digitBit(rem.digit);
    const cur = readNum(candidates, rem.cell);
    if ((cur & bit) === 0) return false;
    const next = cur & ~bit;
    candidates[rem.cell] = next;
    if (next === 0) return false;
  }
  return true;
}

function finishPlaceStep(
  values: readonly number[],
  steps: ProofStep[],
  place: Extract<ProofStep, { kind: 'place' }>,
  solution: Grid | null
): HintResult {
  if (solution !== null && Number(solution[place.move.cell]) !== place.move.digit) {
    return { kind: 'unavailable', reason: 'invalid' };
  }
  steps.push(place);
  return verifyProofSteps(values, steps).valid
    ? { kind: 'proof', steps }
    : { kind: 'unavailable', reason: 'invalid' };
}

function deriveProofFromCleanBoard(
  values: readonly number[],
  difficulty: Difficulty,
  selected: number | null,
  solution: Grid | null
): HintResult {
  const candidates = computeCandidates(values);
  const steps: ProofStep[] = [];
  for (let guard = 0; guard < 729; guard++) {
    const place = findPlacementStep(values, candidates, difficulty, selected);
    if (place && place.kind === 'place') return finishPlaceStep(values, steps, place, solution);
    const rem = findRemovalStep(candidates, difficulty, selected);
    if (!rem || rem.kind !== 'remove') return { kind: 'unavailable', reason: 'stalled' };
    if (!applyRemovalsChecked(candidates, rem.removals, solution)) {
      return { kind: 'unavailable', reason: 'invalid' };
    }
    steps.push(rem);
  }
  return { kind: 'unavailable', reason: 'stalled' };
}

function findMistakeCell(givens: Grid, entries: Grid, solution: Grid, selected: number | null): number | null {
  if (
    selected !== null &&
    givens[selected] === '0' &&
    entries[selected] !== '0' &&
    entries[selected] !== solution[selected]
  ) {
    return selected;
  }
  for (let i = 0; i < 81; i++) {
    if (givens[i] === '0' && entries[i] !== '0' && entries[i] !== solution[i]) return i;
  }
  return null;
}

export function planHint(
  givens: Grid,
  entries: Grid,
  level: ControlledLevel,
  selected: number | null
): HintResult {
  const values = mergeBoard(givens, entries);
  const conflicts = findConflicts(values);
  if (conflicts.cells.length > 0) {
    return { kind: 'conflict', cells: conflicts.cells, units: conflicts.units };
  }
  const mistake = findMistakeCell(givens, entries, level.solution, selected);
  if (mistake !== null) return { kind: 'mistake', cell: mistake };
  return deriveProofFromCleanBoard(values, level.difficulty, selected, level.solution);
}

export function solveWithTechniques(givens: Grid, maxDifficulty: Difficulty): TechniqueSolveResult {
  const values = mergeBoard(givens, '0'.repeat(81));
  const allSteps: ProofStep[] = [];
  const usedRules = new Set<LogicRule>();

  while (values.includes(0)) {
    const res = deriveProofFromCleanBoard(values, maxDifficulty, null, null);
    if (res.kind !== 'proof') return { solved: false, steps: allSteps, usedRules };
    for (const s of res.steps) {
      allSteps.push(s);
      usedRules.add(s.rule);
      if (s.kind === 'place') values[s.move.cell] = s.move.digit;
    }
  }
  return { solved: true, steps: allSteps, usedRules };
}
