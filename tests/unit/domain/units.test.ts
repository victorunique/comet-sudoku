import { describe, expect, it } from 'vitest';
import {
  ALL_CANDIDATES,
  BOX_UNITS,
  CELL_PEERS,
  CELL_UNITS,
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
} from '../../../src/domain/units.js';

describe('domain/units', () => {
  it('precomputes exact 27 units with exact cell membership', () => {
    expect(UNITS).toHaveLength(27);
    expect(ROW_UNITS[0]).toEqual({ kind: 'row', index: 0, cells: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
    expect(ROW_UNITS[8]).toEqual({ kind: 'row', index: 8, cells: [72, 73, 74, 75, 76, 77, 78, 79, 80] });
    expect(COL_UNITS[0]).toEqual({ kind: 'column', index: 0, cells: [0, 9, 18, 27, 36, 45, 54, 63, 72] });
    expect(COL_UNITS[8]).toEqual({ kind: 'column', index: 8, cells: [8, 17, 26, 35, 44, 53, 62, 71, 80] });
    expect(BOX_UNITS[0]).toEqual({ kind: 'box', index: 0, cells: [0, 1, 2, 9, 10, 11, 18, 19, 20] });
    expect(BOX_UNITS[4]).toEqual({ kind: 'box', index: 4, cells: [30, 31, 32, 39, 40, 41, 48, 49, 50] });
    expect(BOX_UNITS[8]).toEqual({ kind: 'box', index: 8, cells: [60, 61, 62, 69, 70, 71, 78, 79, 80] });
    expect(getRowUnit(2).index).toBe(2);
    expect(getColUnit(5).index).toBe(5);
    expect(getBoxUnit(7).index).toBe(7);
  });

  it('computes exact coordinates and box index across corners and center', () => {
    expect([cellRow(0), cellCol(0), cellBox(0)]).toEqual([0, 0, 0]);
    expect([cellRow(20), cellCol(20), cellBox(20)]).toEqual([2, 2, 0]);
    expect([cellRow(40), cellCol(40), cellBox(40)]).toEqual([4, 4, 4]);
    expect([cellRow(80), cellCol(80), cellBox(80)]).toEqual([8, 8, 8]);
  });

  it('assigns exact 3 units and 20 sorted unique peers to every cell', () => {
    expect(CELL_UNITS).toHaveLength(81);
    expect(CELL_PEERS).toHaveLength(81);
    expect(CELL_PEERS[0]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 27, 36, 45, 54, 63, 72]);
    for (let i = 0; i < 81; i++) {
      expect(CELL_UNITS[i]).toHaveLength(3);
      expect(CELL_PEERS[i]).toHaveLength(20);
      expect(CELL_PEERS[i]).not.toContain(i);
    }
  });

  it('provides exact bitmask and readNum helpers', () => {
    expect(ALL_CANDIDATES).toBe(0x1ff);
    expect(digitBit(1)).toBe(1);
    expect(digitBit(5)).toBe(16);
    expect(digitBit(9)).toBe(256);
    expect(popcount(0)).toBe(0);
    expect(popcount(ALL_CANDIDATES)).toBe(9);
    expect(popcount(digitBit(3) | digitBit(6))).toBe(2);
    expect(maskToDigits(digitBit(1) | digitBit(4) | digitBit(9))).toEqual([1, 4, 9]);
    expect(maskToDigits(0)).toEqual([]);
    expect(readNum([7, 8], 1)).toBe(8);
    expect(readNum([7, 8], 5)).toBe(0);
  });
});
