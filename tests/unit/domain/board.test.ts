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
    expect(values[0]).toBe(4); // given protected
    expect(values[2]).toBe(3); // editable cell filled
  });

  it('detects row, column, and box conflicts across all involved cells', () => {
    // Row 2 (index 15 = r2c7) filled with 3 conflicts with r2c9 (index 17) which is given 3
    const chars = Array.from({ length: 81 }, () => '0');
    chars[15] = '3';
    const inspection = inspectBoard(E1_GIVENS, chars.join(''));
    expect(inspection.conflicts.cells).toEqual([15, 17]);
    expect(inspection.conflicts.units).toContainEqual({ kind: 'row', index: 1 });
    expect(inspection.conflicts.units).toContainEqual({ kind: 'box', index: 2 });
    expect(inspection.isComplete).toBe(false);
    expect(inspection.isValidComplete).toBe(false);
  });

  it('recognizes a valid complete board', () => {
    const entries = Array.from({ length: 81 }, (_, i) =>
      E1_GIVENS[i] === '0' ? (E1_SOLUTION[i] ?? '0') : '0'
    ).join('');
    const inspection = inspectBoard(E1_GIVENS, entries);
    expect(inspection.emptyCount).toBe(0);
    expect(inspection.conflicts.cells).toEqual([]);
    expect(inspection.isComplete).toBe(true);
    expect(inspection.isValidComplete).toBe(true);
  });

  it('computes bitmask candidates for empty cells and 0 for filled cells', () => {
    const values = mergeBoard(E1_GIVENS, '0'.repeat(81));
    const candidates = computeCandidates(values);
    expect(candidates[0]).toBe(0);
    // Row 1 is 4,7,0,8,1,5,6,2,9 -> cell 2 only has candidate 3
    expect(candidates[2]).toBe(digitBit(3));
  });
});
