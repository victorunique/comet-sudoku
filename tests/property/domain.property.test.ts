import { describe, expect, it } from 'vitest';
import { inspectBoard, mergeBoard } from '../../src/domain/board.js';
import { deriveProgress } from '../../src/domain/progress.js';
import type { Catalog, LevelRecordV1 } from '../../src/domain/types.js';

const E1_GIVENS =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('property tests: domain invariants', () => {
  it('preserves givens immutability and conflict symmetry across 500 seeded random board edits', () => {
    const rng = makeRng(20261218);
    const entries = Array.from({ length: 81 }, () => '0');

    for (let step = 0; step < 500; step++) {
      const cell = Math.floor(rng() * 81);
      const digit = Math.floor(rng() * 10);
      entries[cell] = String(digit);
      const entryStr = entries.join('');
      const merged = mergeBoard(E1_GIVENS, entryStr);

      for (let i = 0; i < 81; i++) {
        if (E1_GIVENS[i] !== '0') {
          expect(merged[i]).toBe(Number(E1_GIVENS[i]));
        }
      }

      const inspection = inspectBoard(E1_GIVENS, entryStr);
      expect(inspection.emptyCount).toBe(merged.filter((v) => v === 0).length);
      if (inspection.conflicts.cells.length > 0) {
        expect(inspection.conflicts.units.length).toBeGreaterThan(0);
        expect(inspection.isValidComplete).toBe(false);
      }
    }
  });

  it('never double-counts replays or unlocks out of order across random completion sequences', () => {
    const catalog: Catalog = {
      schema: 1,
      catalogVersion: '1.0.0',
      releaseId: 'rel-prop',
      packs: [
        {
          packId: 'e1',
          packVersion: 1,
          difficulty: 'easy',
          url: '/packs/e1.json',
          entries: Array.from({ length: 10 }, (_, i) => ({
            id: `cs-e-${i + 1}`,
            ordinal: i + 1,
            givens: E1_GIVENS
          }))
        }
      ]
    };

    const records = new Map<string, LevelRecordV1>();
    const rng = makeRng(42);
    let seq = 0;

    for (let step = 0; step < 100; step++) {
      const summary = deriveProgress(catalog, records);
      const unlocked = summary.byDifficulty.easy.levels.filter((l) => l.unlocked);
      const target = unlocked[Math.floor(rng() * unlocked.length)];
      if (!target) continue;

      seq++;
      const existing = records.get(target.id);
      records.set(target.id, {
        schema: 1,
        id: target.id,
        givens: target.givens,
        rev: (existing?.rev ?? 0) + 1,
        firstWinSeq: existing?.firstWinSeq ?? seq,
        lastWinSeq: seq,
        active: null
      });

      const after = deriveProgress(catalog, records);
      expect(after.totalDone).toBeLessThanOrEqual(10);
      expect(after.totalDone).toBeGreaterThanOrEqual(summary.totalDone);
      if (existing?.firstWinSeq !== null && existing !== undefined) {
        expect(after.totalDone).toBe(summary.totalDone);
      }
    }
  });
});
