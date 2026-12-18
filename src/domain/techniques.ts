import type { Move, ProofStep, Unit, UnitDef } from './types.js';
import {
  ALL_CANDIDATES,
  BOX_UNITS,
  COL_UNITS,
  ROW_UNITS,
  UNITS,
  cellBox,
  cellCol,
  cellRow,
  digitBit,
  getBoxUnit,
  getColUnit,
  getRowUnit,
  maskToDigits,
  popcount,
  readNum
} from './units.js';

function unitSharesCell(units: readonly Unit[], selected: number | null): boolean {
  if (selected === null) return false;
  const r = cellRow(selected);
  const c = cellCol(selected);
  const b = cellBox(selected);
  return units.some(
    (u) =>
      (u.kind === 'row' && u.index === r) ||
      (u.kind === 'column' && u.index === c) ||
      (u.kind === 'box' && u.index === b)
  );
}

function scoreStep(step: ProofStep, selected: number | null): number {
  if (selected === null) return 2;
  if (step.kind === 'place' && step.move.cell === selected) return 0;
  if (step.kind === 'remove' && step.removals.some((m) => m.cell === selected)) return 0;
  return unitSharesCell(step.units, selected) ? 1 : 2;
}

function pickPreferred<T extends ProofStep>(steps: T[], selected: number | null): T | null {
  let best: T | null = steps[0] ?? null;
  if (!best) return null;
  let bestScore = scoreStep(best, selected);
  for (let i = 1; i < steps.length; i++) {
    const candidate = steps[i] as T;
    const score = scoreStep(candidate, selected);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function checkUnitFullHouse(
  unit: UnitDef,
  values: readonly number[],
  candidates: readonly number[]
): ProofStep | null {
  const empties = unit.cells.filter((c) => readNum(values, c) === 0);
  const emptyCell = empties[0];
  if (empties.length !== 1 || emptyCell === undefined) return null;
  let used = 0;
  for (const c of unit.cells) {
    const v = readNum(values, c);
    if (v !== 0) used |= digitBit(v);
  }
  const missingMask = ALL_CANDIDATES & ~used;
  const digit = maskToDigits(missingMask)[0];
  if (popcount(missingMask) !== 1 || digit === undefined || (readNum(candidates, emptyCell) & missingMask) === 0) {
    return null;
  }
  return {
    kind: 'place',
    rule: 'full',
    evidence: unit.cells.filter((c) => c !== emptyCell),
    units: [{ kind: unit.kind, index: unit.index }],
    move: { cell: emptyCell, digit }
  };
}

export function findFullHouse(
  values: readonly number[],
  candidates: readonly number[],
  selected: number | null
): ProofStep | null {
  const steps: ProofStep[] = [];
  for (const unit of UNITS) {
    const step = checkUnitFullHouse(unit, values, candidates);
    if (step) steps.push(step);
  }
  return pickPreferred(steps, selected);
}

export function findNakedSingle(
  values: readonly number[],
  candidates: readonly number[],
  selected: number | null
): ProofStep | null {
  const steps: ProofStep[] = [];
  for (let cell = 0; cell < 81; cell++) {
    if (values[cell] !== 0) continue;
    const mask = readNum(candidates, cell);
    if (popcount(mask) !== 1) continue;
    const digit = maskToDigits(mask)[0] as number;
    steps.push({
      kind: 'place',
      rule: 'naked',
      evidence: [cell],
      units: [
        { kind: 'row', index: cellRow(cell) },
        { kind: 'column', index: cellCol(cell) },
        { kind: 'box', index: cellBox(cell) }
      ],
      move: { cell, digit }
    });
  }
  return pickPreferred(steps, selected);
}

function collectHiddenInUnit(unit: UnitDef, candidates: readonly number[], out: ProofStep[]): void {
  for (let d = 1; d <= 9; d++) {
    const bit = digitBit(d);
    const matches = unit.cells.filter((c) => (readNum(candidates, c) & bit) !== 0);
    if (matches.length === 1) {
      const target = matches[0] as number;
      out.push({
        kind: 'place',
        rule: 'hidden',
        evidence: [target],
        units: [{ kind: unit.kind, index: unit.index }],
        move: { cell: target, digit: d }
      });
    }
  }
}

export function findHiddenSingle(candidates: readonly number[], selected: number | null): ProofStep | null {
  const steps: ProofStep[] = [];
  for (const unit of UNITS) collectHiddenInUnit(unit, candidates, steps);
  return pickPreferred(steps, selected);
}

function checkPointingForLine(
  box: UnitDef,
  line: UnitDef,
  digit: number,
  evidence: number[],
  candidates: readonly number[]
): ProofStep | null {
  const bit = digitBit(digit);
  const removals: Move[] = [];
  for (const c of line.cells) {
    if (cellBox(c) !== box.index && (readNum(candidates, c) & bit) !== 0) {
      removals.push({ cell: c, digit });
    }
  }
  if (removals.length === 0) return null;
  return {
    kind: 'remove',
    rule: 'pointing',
    evidence,
    units: [
      { kind: 'box', index: box.index },
      { kind: line.kind, index: line.index }
    ],
    removals
  };
}

function collectPointingInBox(box: UnitDef, candidates: readonly number[], out: ProofStep[]): void {
  for (let d = 1; d <= 9; d++) {
    const bit = digitBit(d);
    const cells = box.cells.filter((c) => (readNum(candidates, c) & bit) !== 0);
    if (cells.length < 2) continue;
    const first = cells[0] as number;
    const r = cellRow(first);
    if (cells.every((c) => cellRow(c) === r)) {
      const step = checkPointingForLine(box, getRowUnit(r), d, cells, candidates);
      if (step) out.push(step);
    }
    const col = cellCol(first);
    if (cells.every((c) => cellCol(c) === col)) {
      const step = checkPointingForLine(box, getColUnit(col), d, cells, candidates);
      if (step) out.push(step);
    }
  }
}

function collectClaimingInLine(line: UnitDef, candidates: readonly number[], out: ProofStep[]): void {
  for (let d = 1; d <= 9; d++) {
    const bit = digitBit(d);
    const cells = line.cells.filter((c) => (readNum(candidates, c) & bit) !== 0);
    if (cells.length < 2) continue;
    const boxIdx = cellBox(cells[0] as number);
    if (!cells.every((c) => cellBox(c) === boxIdx)) continue;
    const box = getBoxUnit(boxIdx);
    const removals = box.cells
      .filter((c) => (line.kind === 'row' ? cellRow(c) !== line.index : cellCol(c) !== line.index))
      .filter((c) => (readNum(candidates, c) & bit) !== 0)
      .map((cell) => ({ cell, digit: d }));
    if (removals.length > 0) {
      out.push({
        kind: 'remove',
        rule: 'claiming',
        evidence: cells,
        units: [
          { kind: line.kind, index: line.index },
          { kind: 'box', index: box.index }
        ],
        removals
      });
    }
  }
}

export function findLockedCandidates(candidates: readonly number[], selected: number | null): ProofStep | null {
  const steps: ProofStep[] = [];
  for (const box of BOX_UNITS) collectPointingInBox(box, candidates, steps);
  for (const row of ROW_UNITS) collectClaimingInLine(row, candidates, steps);
  for (const col of COL_UNITS) collectClaimingInLine(col, candidates, steps);
  return pickPreferred(steps, selected);
}

function collectPairRemovals(
  unit: UnitDef,
  pairCells: [number, number],
  pairMask: number,
  candidates: readonly number[]
): Move[] {
  const digits = maskToDigits(pairMask);
  const removals: Move[] = [];
  for (const c of unit.cells) {
    if (c === pairCells[0] || c === pairCells[1]) continue;
    const common = readNum(candidates, c) & pairMask;
    if (common === 0) continue;
    for (const d of digits) {
      if ((common & digitBit(d)) !== 0) removals.push({ cell: c, digit: d });
    }
  }
  return removals;
}

function collectNakedPairsInUnit(unit: UnitDef, candidates: readonly number[], out: ProofStep[]): void {
  const biCells = unit.cells.filter((c) => popcount(readNum(candidates, c)) === 2);
  for (let i = 0; i < biCells.length; i++) {
    for (let j = i + 1; j < biCells.length; j++) {
      const c1 = biCells[i] as number;
      const c2 = biCells[j] as number;
      const mask = readNum(candidates, c1);
      if (mask !== readNum(candidates, c2)) continue;
      const removals = collectPairRemovals(unit, [c1, c2], mask, candidates);
      if (removals.length > 0) {
        out.push({
          kind: 'remove',
          rule: 'pair',
          evidence: [c1, c2],
          units: [{ kind: unit.kind, index: unit.index }],
          removals
        });
      }
    }
  }
}

export function findNakedPair(candidates: readonly number[], selected: number | null): ProofStep | null {
  const steps: ProofStep[] = [];
  for (const unit of UNITS) collectNakedPairsInUnit(unit, candidates, steps);
  return pickPreferred(steps, selected);
}
