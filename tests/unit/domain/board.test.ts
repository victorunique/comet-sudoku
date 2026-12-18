import { describe, expect, it } from 'vitest';
import { computeCandidates, inspectBoard, mergeBoard } from '../../../src/domain/board.js';
import { digitBit } from '../../../src/domain/units.js';

const E1_GIVENS =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const E1_SOLUTION =
  '473815629158962473629347158236478591784159236591623784817596342965234817342781965';

describe('domain/board', () => {
  it('merges givens and player entries without overwriting givens', () => {
    const entries = '903' + '0'.repeat(78);
    const values = mergeBoard(E1_GIVENS, entries);
    expect(values).toHaveLength(81);
    expect(values[0]).toBe(4);
    expect(values[1]).toBe(7);
    expect(values[2]).toBe(3);
    expect(values[80]).toBe(0);
  });

  it('detects row, column, and box conflicts across all involved cells in sorted order', () => {
    const chars = Array.from({ length: 81 }, () => '0');
    chars[15] = '3'; // conflicts with r2c9 (17) in row 1 & box 2
    chars[13] = '5'; // conflicts with r1c6 (5) in box 1, r2c2 (10) in row 1, r5c5 (40) in col 4
    const inspection = inspectBoard(E1_GIVENS, chars.join(''));
    expect(inspection.conflicts.cells).toEqual([5, 10, 13, 15, 17, 40]);
    expect(inspection.conflicts.units).toEqual([
      { kind: 'row', index: 1 },
      { kind: 'column', index: 4 },
      { kind: 'box', index: 1 },
      { kind: 'box', index: 2 }
    ]);
    expect(inspection.emptyCount).toBe(31);
    expect(inspection.isComplete).toBe(false);
    expect(inspection.isValidComplete).toBe(false);
  });

  it('recognizes a valid complete board and rejects a full board with conflicts', () => {
    const entries = Array.from({ length: 81 }, (_, i) =>
      E1_GIVENS[i] === '0' ? (E1_SOLUTION[i] ?? '0') : '0'
    ).join('');
    const ok = inspectBoard(E1_GIVENS, entries);
    expect(ok.emptyCount).toBe(0);
    expect(ok.conflicts).toEqual({ cells: [], units: [] });
    expect(ok.isComplete).toBe(true);
    expect(ok.isValidComplete).toBe(true);

    const badEntries = entries.slice(0, 2) + '4' + entries.slice(3);
    const bad = inspectBoard(E1_GIVENS, badEntries);
    expect(bad.isComplete).toBe(true);
    expect(bad.isValidComplete).toBe(false);
  });

  it('computes exact bitmask candidates for empty cells and 0 for filled cells', () => {
    const values = mergeBoard(E1_GIVENS, '0'.repeat(81));
    const candidates = computeCandidates(values);
    expect(candidates[0]).toBe(0);
    expect(candidates[2]).toBe(digitBit(3));
    expect(candidates[15]).toBe(digitBit(4));
  });
});
