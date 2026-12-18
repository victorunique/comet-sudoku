import { describe, expect, it } from 'vitest';
import { deriveProgress } from '../../../src/domain/progress.js';
import type { Catalog, LevelRecordV1 } from '../../../src/domain/types.js';

const G = '0'.repeat(81);

function makeCatalog(easyCount = 2, mediumCount = 2, hardCount = 2): Catalog {
  return {
    schema: 1,
    catalogVersion: '1.0.0',
    releaseId: 'rel-1',
    packs: [
      {
        packId: 'easy-01',
        packVersion: 1,
        difficulty: 'easy',
        url: '/packs/easy-01.json',
        entries: Array.from({ length: easyCount }, (_, i) => ({
          id: `cs-e-${i + 1}`,
          ordinal: i + 1,
          givens: G
        })).reverse() // intentionally reversed to test sorting
      },
      {
        packId: 'medium-01',
        packVersion: 1,
        difficulty: 'medium',
        url: '/packs/medium-01.json',
        entries: Array.from({ length: mediumCount }, (_, i) => ({
          id: `cs-m-${i + 1}`,
          ordinal: i + 1,
          givens: G
        }))
      },
      {
        packId: 'hard-01',
        packVersion: 1,
        difficulty: 'hard',
        url: '/packs/hard-01.json',
        entries: Array.from({ length: hardCount }, (_, i) => ({
          id: `cs-h-${i + 1}`,
          ordinal: i + 1,
          givens: G
        }))
      }
    ]
  };
}

function makeRec(overrides: Partial<LevelRecordV1> & { id: string }): LevelRecordV1 {
  return {
    schema: 1,
    givens: G,
    rev: 1,
    firstWinSeq: null,
    lastWinSeq: null,
    active: null,
    ...overrides
  };
}

describe('domain/progress', () => {
  it('opens level 1 of each difficulty, sorts ordinals, and sets prerequisites & nextLevelId', () => {
    const progress = deriveProgress(makeCatalog(), new Map());
    expect(progress.totalDone).toBe(0);
    expect(progress.totalCount).toBe(6);
    expect(progress.allComplete).toBe(false);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-e-1', isContinue: false });

    const e1 = progress.levels.get('cs-e-1');
    const e2 = progress.levels.get('cs-e-2');
    expect(e1?.ordinal).toBe(1);
    expect(e1?.status).toBe('ready');
    expect(e1?.prerequisiteId).toBeNull();
    expect(e1?.prerequisiteOrdinal).toBeNull();
    expect(e1?.nextLevelId).toBe('cs-e-2');
    expect(e2?.status).toBe('locked');
    expect(e2?.prerequisiteId).toBe('cs-e-1');
    expect(e2?.prerequisiteOrdinal).toBe(1);
    expect(e2?.nextLevelId).toBeNull();
    expect(progress.byDifficulty.easy.recommendedLevelId).toBe('cs-e-1');
  });

  it('tracks independent unlocks and last-won difficulty recommendation (T01)', () => {
    const records = new Map<string, LevelRecordV1>([
      ['cs-e-1', makeRec({ id: 'cs-e-1', firstWinSeq: 1, lastWinSeq: 1 })],
      ['cs-h-1', makeRec({ id: 'cs-h-1', firstWinSeq: 2, lastWinSeq: 5 })]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.totalDone).toBe(2);
    expect(progress.byDifficulty.hard.done).toBe(1);
    expect(progress.levels.get('cs-h-1')?.status).toBe('completed');
    expect(progress.levels.get('cs-h-2')?.unlocked).toBe(true);
    expect(progress.levels.get('cs-m-2')?.unlocked).toBe(false);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-h-2', isContinue: false });
  });

  it('prioritizes most recently played unlocked active attempt and distinguishes in_progress vs replaying', () => {
    const records = new Map<string, LevelRecordV1>([
      [
        'cs-e-1',
        makeRec({
          id: 'cs-e-1',
          firstWinSeq: 1,
          lastWinSeq: 1,
          active: { attemptId: 'a1', entries: G, notes: Array(81).fill(0), lastPlayedSeq: 5 }
        })
      ],
      [
        'cs-m-1',
        makeRec({
          id: 'cs-m-1',
          active: { attemptId: 'a2', entries: G, notes: Array(81).fill(0), lastPlayedSeq: 3 }
        })
      ],
      [
        'cs-m-2',
        makeRec({
          id: 'cs-m-2',
          active: { attemptId: 'a3', entries: G, notes: Array(81).fill(0), lastPlayedSeq: 99 } // locked! must be ignored
        })
      ]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-e-1', isContinue: true });
    expect(progress.levels.get('cs-e-1')?.status).toBe('replaying');
    expect(progress.levels.get('cs-m-1')?.status).toBe('in_progress');
  });

  it('reports allComplete when every level is done and sends to Levels when last-won difficulty is complete', () => {
    const records = new Map<string, LevelRecordV1>([
      ['cs-e-1', makeRec({ id: 'cs-e-1', firstWinSeq: 1, lastWinSeq: 1 })],
      ['cs-m-1', makeRec({ id: 'cs-m-1', firstWinSeq: 2, lastWinSeq: 2 })],
      ['cs-h-1', makeRec({ id: 'cs-h-1', firstWinSeq: 3, lastWinSeq: 3 })]
    ]);
    const progress = deriveProgress(makeCatalog(1, 1, 1), records);
    expect(progress.allComplete).toBe(true);
    expect(progress.totalDone).toBe(3);
    expect(progress.totalCount).toBe(3);
    expect(progress.continueTarget).toEqual({ kind: 'levels' });
    expect(progress.byDifficulty.hard.recommendedLevelId).toBeNull();
  });

  it('handles empty catalog and ignores records not in current catalog', () => {
    const empty = deriveProgress({ schema: 1, catalogVersion: '0', releaseId: 'r', packs: [] }, new Map());
    expect(empty.allComplete).toBe(false);
    expect(empty.continueTarget).toEqual({ kind: 'levels' });

    const records = new Map<string, LevelRecordV1>([
      ['cs-e-1', makeRec({ id: 'cs-e-1', firstWinSeq: 1, lastWinSeq: 1 })],
      ['cs-e-99', makeRec({ id: 'cs-e-99', firstWinSeq: 2, lastWinSeq: 2 })]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.totalDone).toBe(1);
    expect(progress.totalCount).toBe(6);
  });
});
