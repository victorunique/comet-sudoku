import type { BoardInspection, ConflictInfo, Grid, Unit } from './types.js';
import { ALL_CANDIDATES, CELL_PEERS, UNITS, digitBit, readNum } from './units.js';

export function mergeBoard(givens: Grid, entries: Grid): number[] {
  const values = new Array<number>(81);
  for (let i = 0; i < 81; i++) {
    const g = Number(givens[i]);
    values[i] = g !== 0 ? g : Number(entries[i]);
  }
  return values;
}

function collectUnitConflicts(values: readonly number[], cells: readonly number[]): number[] {
  const positions: number[][] = Array.from({ length: 10 }, () => []);
  for (const cell of cells) {
    const v = readNum(values, cell);
    if (v !== 0) positions[v]?.push(cell);
  }
  const dupCells: number[] = [];
  for (let d = 1; d <= 9; d++) {
    const list = positions[d];
    if (list && list.length > 1) dupCells.push(...list);
  }
  return dupCells;
}

export function findConflicts(values: readonly number[]): ConflictInfo {
  const cellSet = new Set<number>();
  const units: Unit[] = [];
  for (const unit of UNITS) {
    const dups = collectUnitConflicts(values, unit.cells);
    if (dups.length > 0) {
      units.push({ kind: unit.kind, index: unit.index });
      for (const c of dups) cellSet.add(c);
    }
  }
  return { cells: Array.from(cellSet).sort((a, b) => a - b), units };
}

export function computeCandidates(values: readonly number[]): number[] {
  const candidates = new Array<number>(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) continue;
    let used = 0;
    const peers = CELL_PEERS[i] as readonly number[];
    for (const peer of peers) {
      const v = readNum(values, peer);
      if (v !== 0) used |= digitBit(v);
    }
    candidates[i] = ALL_CANDIDATES & ~used;
  }
  return candidates;
}

export function inspectBoard(givens: Grid, entries: Grid): BoardInspection {
  const values = mergeBoard(givens, entries);
  const conflicts = findConflicts(values);
  let emptyCount = 0;
  for (let i = 0; i < 81; i++) {
    if (values[i] === 0) emptyCount++;
  }
  const isComplete = emptyCount === 0;
  return {
    values,
    conflicts,
    emptyCount,
    isComplete,
    isValidComplete: isComplete && conflicts.cells.length === 0
  };
}
