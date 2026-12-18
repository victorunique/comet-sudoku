import { describe, expect, it } from 'vitest';
import {
  ALL_CANDIDATES,
  CELL_PEERS,
  CELL_UNITS,
  UNITS,
  cellBox,
  cellCol,
  cellRow,
  digitBit,
  maskToDigits,
  popcount
} from '../../../src/domain/units.js';

describe('domain/units', () => {
  it('precomputes exactly 27 units (9 rows, 9 columns, 9 boxes) of 9 cells each', () => {
    expect(UNITS).toHaveLength(27);
    const rows = UNITS.filter((u) => u.kind === 'row');
    const cols = UNITS.filter((u) => u.kind === 'column');
    const boxes = UNITS.filter((u) => u.kind === 'box');
    expect(rows).toHaveLength(9);
    expect(cols).toHaveLength(9);
    expect(boxes).toHaveLength(9);

    for (const unit of UNITS) {
      expect(unit.cells).toHaveLength(9);
      expect(new Set(unit.cells).size).toBe(9);
    }
  });

  it('computes coordinates and box index accurately', () => {
    expect(cellRow(0)).toBe(0);
    expect(cellCol(0)).toBe(0);
    expect(cellBox(0)).toBe(0);
    expect(cellRow(20)).toBe(2);
    expect(cellCol(20)).toBe(2);
    expect(cellBox(20)).toBe(0);
    expect(cellRow(80)).toBe(8);
    expect(cellCol(80)).toBe(8);
    expect(cellBox(80)).toBe(8);
    expect(cellBox(40)).toBe(4);
  });

  it('assigns exactly 3 units and 20 unique peers to every cell', () => {
    expect(CELL_UNITS).toHaveLength(81);
    expect(CELL_PEERS).toHaveLength(81);
    for (let i = 0; i < 81; i++) {
      const units = CELL_UNITS[i];
      const peers = CELL_PEERS[i];
      expect(units).toHaveLength(3);
      expect(peers).toHaveLength(20);
      expect(new Set(peers).size).toBe(20);
      expect(peers).not.toContain(i);
    }
  });

  it('provides accurate bitmask helpers', () => {
    expect(ALL_CANDIDATES).toBe(0x1ff);
    expect(digitBit(1)).toBe(1);
    expect(digitBit(9)).toBe(256);
    expect(popcount(0)).toBe(0);
    expect(popcount(ALL_CANDIDATES)).toBe(9);
    expect(popcount(digitBit(3) | digitBit(6))).toBe(2);
    expect(maskToDigits(digitBit(2) | digitBit(4) | digitBit(9))).toEqual([2, 4, 9]);
    expect(maskToDigits(0)).toEqual([]);
  });
});
