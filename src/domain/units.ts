import type { UnitDef } from './types.js';

export const ALL_CANDIDATES = 0x1ff;

export function cellRow(cell: number): number {
  return Math.floor(cell / 9);
}

export function cellCol(cell: number): number {
  return cell % 9;
}

export function cellBox(cell: number): number {
  return Math.floor(cellRow(cell) / 3) * 3 + Math.floor(cellCol(cell) / 3);
}

export function digitBit(digit: number): number {
  return 1 << (digit - 1);
}

export function popcount(mask: number): number {
  let count = 0;
  let m = mask;
  while (m > 0) {
    m &= m - 1;
    count++;
  }
  return count;
}

export function maskToDigits(mask: number): number[] {
  const digits: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if ((mask & digitBit(d)) !== 0) {
      digits.push(d);
    }
  }
  return digits;
}

function buildRowUnit(r: number): UnitDef {
  return { kind: 'row', index: r, cells: Array.from({ length: 9 }, (_, c) => r * 9 + c) };
}

function buildColUnit(c: number): UnitDef {
  return { kind: 'column', index: c, cells: Array.from({ length: 9 }, (_, r) => r * 9 + c) };
}

function buildBoxUnit(b: number): UnitDef {
  const baseR = Math.floor(b / 3) * 3;
  const baseC = (b % 3) * 3;
  const cells: number[] = [];
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      cells.push((baseR + dr) * 9 + (baseC + dc));
    }
  }
  return { kind: 'box', index: b, cells };
}

export const ROW_UNITS: readonly UnitDef[] = Array.from({ length: 9 }, (_, i) => buildRowUnit(i));
export const COL_UNITS: readonly UnitDef[] = Array.from({ length: 9 }, (_, i) => buildColUnit(i));
export const BOX_UNITS: readonly UnitDef[] = Array.from({ length: 9 }, (_, i) => buildBoxUnit(i));
export const UNITS: readonly UnitDef[] = [...ROW_UNITS, ...COL_UNITS, ...BOX_UNITS];

export function readNum(arr: readonly number[], index: number): number {
  return arr[index] ?? 0;
}

export function getRowUnit(index: number): UnitDef {
  return ROW_UNITS[index] as UnitDef;
}

export function getColUnit(index: number): UnitDef {
  return COL_UNITS[index] as UnitDef;
}

export function getBoxUnit(index: number): UnitDef {
  return BOX_UNITS[index] as UnitDef;
}

export const CELL_UNITS: readonly (readonly UnitDef[])[] = Array.from({ length: 81 }, (_, cell) => [
  getRowUnit(cellRow(cell)),
  getColUnit(cellCol(cell)),
  getBoxUnit(cellBox(cell))
]);

function buildPeersForCell(cell: number): readonly number[] {
  const set = new Set<number>();
  for (const unit of CELL_UNITS[cell] ?? []) {
    for (const c of unit.cells) {
      if (c !== cell) set.add(c);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export const CELL_PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, i) =>
  buildPeersForCell(i)
);
