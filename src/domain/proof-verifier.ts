import type { Move, ProofStep, Unit, UnitDef } from './types.js';
import { digitBit, getBoxUnit, getColUnit, getRowUnit, popcount, readNum } from './units.js';
import { computeCandidates } from './board.js';

export interface VerifyResult {
  valid: boolean;
  reason?: string;
}

function getUnitDef(unit: Unit): UnitDef {
  if (unit.kind === 'row') return getRowUnit(unit.index);
  if (unit.kind === 'column') return getColUnit(unit.index);
  return getBoxUnit(unit.index);
}

function verifyUnitPlace(
  rule: 'full' | 'hidden',
  unit: UnitDef,
  cell: number,
  bit: number,
  values: readonly number[],
  candidates: readonly number[]
): VerifyResult {
  if (rule === 'full') {
    const empties = unit.cells.filter((c) => values[c] === 0);
    return empties.length === 1 && empties[0] === cell
      ? { valid: true }
      : { valid: false, reason: 'Not a full house' };
  }
  const matches = unit.cells.filter((c) => (readNum(candidates, c) & bit) !== 0);
  return matches.length === 1 && matches[0] === cell
    ? { valid: true }
    : { valid: false, reason: 'Not a hidden single' };
}

function verifyPlaceStep(
  step: Extract<ProofStep, { kind: 'place' }>,
  values: readonly number[],
  candidates: readonly number[]
): VerifyResult {
  const { cell, digit } = step.move;
  const bit = digitBit(digit);
  const mask = readNum(candidates, cell);
  if (values[cell] !== 0 || (mask & bit) === 0) {
    return { valid: false, reason: 'Target cell cannot take digit' };
  }
  if (step.rule === 'naked') {
    return popcount(mask) === 1 ? { valid: true } : { valid: false, reason: 'Not a naked single' };
  }
  const firstUnit = step.units[0];
  if (!firstUnit) return { valid: false, reason: 'Missing unit' };
  return verifyUnitPlace(step.rule, getUnitDef(firstUnit), cell, bit, values, candidates);
}

function verifyLockedTargets(
  removals: readonly Move[],
  digit: number,
  sourceSet: ReadonlySet<number>,
  targetSet: ReadonlySet<number>,
  candidates: readonly number[]
): VerifyResult {
  const bit = digitBit(digit);
  for (const rem of removals) {
    if (rem.digit !== digit || sourceSet.has(rem.cell) || !targetSet.has(rem.cell)) {
      return { valid: false, reason: 'Invalid locked candidate removal target' };
    }
    if ((readNum(candidates, rem.cell) & bit) === 0) {
      return { valid: false, reason: 'Removal candidate not present' };
    }
  }
  return { valid: true };
}

function verifyLockedRemoval(
  step: Extract<ProofStep, { kind: 'remove' }>,
  candidates: readonly number[]
): VerifyResult {
  const [u0, u1] = step.units;
  const firstRem = step.removals[0];
  if (!u0 || !u1 || !firstRem) {
    return { valid: false, reason: 'Locked candidates requires two units and removals' };
  }
  const source = getUnitDef(u0);
  const target = getUnitDef(u1);
  const bit = digitBit(firstRem.digit);
  const targetSet = new Set(target.cells);
  const sourceMatches = source.cells.filter((c) => (readNum(candidates, c) & bit) !== 0);
  if (sourceMatches.length < 2 || !sourceMatches.every((c) => targetSet.has(c))) {
    return { valid: false, reason: 'Source candidates not confined to intersection' };
  }
  return verifyLockedTargets(step.removals, firstRem.digit, new Set(source.cells), targetSet, candidates);
}

function verifyPairTargets(
  removals: readonly Move[],
  c1: number,
  c2: number,
  pairMask: number,
  unitSet: ReadonlySet<number>,
  candidates: readonly number[]
): VerifyResult {
  for (const rem of removals) {
    const bit = digitBit(rem.digit);
    if (!unitSet.has(rem.cell) || rem.cell === c1 || rem.cell === c2) {
      return { valid: false, reason: 'Pair removal outside peer cells' };
    }
    if ((pairMask & bit) === 0 || (readNum(candidates, rem.cell) & bit) === 0) {
      return { valid: false, reason: 'Invalid pair removal digit' };
    }
  }
  return { valid: true };
}

function hasValidPairEvidence(c1: number | undefined, c2: number | undefined, candidates: readonly number[]): number | null {
  if (c1 === undefined || c2 === undefined) return null;
  const mask = readNum(candidates, c1);
  return popcount(mask) === 2 && mask === readNum(candidates, c2) ? mask : null;
}

function verifyPairRemoval(
  step: Extract<ProofStep, { kind: 'remove' }>,
  candidates: readonly number[]
): VerifyResult {
  const [c1, c2] = step.evidence;
  const u0 = step.units[0];
  if (!u0 || step.removals.length === 0) return { valid: false, reason: 'Naked pair requires unit and removals' };
  const pairMask = hasValidPairEvidence(c1, c2, candidates);
  if (pairMask === null || c1 === undefined || c2 === undefined) {
    return { valid: false, reason: 'Evidence cells are not a naked pair' };
  }
  const unitSet = new Set(getUnitDef(u0).cells);
  if (!unitSet.has(c1) || !unitSet.has(c2)) return { valid: false, reason: 'Pair cells not in unit' };
  return verifyPairTargets(step.removals, c1, c2, pairMask, unitSet, candidates);
}

function applyRemovals(candidates: number[], removals: readonly Move[]): boolean {
  for (const rem of removals) {
    const bit = digitBit(rem.digit);
    const cur = readNum(candidates, rem.cell);
    if ((cur & bit) === 0) return false;
    const next = cur & ~bit;
    candidates[rem.cell] = next;
    if (next === 0) return false;
  }
  return true;
}

export function verifyProofSteps(values: readonly number[], steps: readonly ProofStep[]): VerifyResult {
  if (steps.length === 0) return { valid: false, reason: 'Empty proof' };
  const candidates = computeCandidates(values);
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i] as ProofStep;
    if (step.kind === 'place') {
      if (i !== steps.length - 1) return { valid: false, reason: 'Place step must be last' };
      return verifyPlaceStep(step, values, candidates);
    }
    const res =
      step.rule === 'pair' ? verifyPairRemoval(step, candidates) : verifyLockedRemoval(step, candidates);
    if (!res.valid) return res;
    if (!applyRemovals(candidates, step.removals)) {
      return { valid: false, reason: 'Removal emptied cell candidates' };
    }
  }
  return { valid: false, reason: 'Proof did not end with placement' };
}
