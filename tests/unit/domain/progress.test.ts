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
        }))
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
  it('opens level 1 of each difficulty for a new player and recommends Play Easy 1', () => {
    const progress = deriveProgress(makeCatalog(), new Map());
    expect(progress.totalDone).toBe(0);
    expect(progress.totalCount).toBe(6);
    expect(progress.allComplete).toBe(false);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-e-1', isContinue: false });

    expect(progress.levels.get('cs-e-1')?.unlocked).toBe(true);
    expect(progress.levels.get('cs-e-2')?.unlocked).toBe(false);
    expect(progress.levels.get('cs-m-1')?.unlocked).toBe(true);
    expect(progress.levels.get('cs-h-1')?.unlocked).toBe(true);
  });

  it('tracks independent unlocks: completing Hard 1 unlocks Hard 2 only (T01)', () => {
    const records = new Map<string, LevelRecordV1>([
      ['cs-h-1', makeRec({ id: 'cs-h-1', firstWinSeq: 1, lastWinSeq: 1 })]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.totalDone).toBe(1);
    expect(progress.byDifficulty.hard.done).toBe(1);
    expect(progress.levels.get('cs-h-2')?.unlocked).toBe(true);
    expect(progress.levels.get('cs-e-2')?.unlocked).toBe(false);
    expect(progress.levels.get('cs-m-2')?.unlocked).toBe(false);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-h-2', isContinue: false });
  });

  it('prioritizes most recently played active attempt for Continue', () => {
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
      ]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.continueTarget).toEqual({ kind: 'play', levelId: 'cs-e-1', isContinue: true });
    expect(progress.levels.get('cs-e-1')?.status).toBe('replaying');
  });

  it('sends player to Levels when last-won difficulty is complete and no active game exists', () => {
    const records = new Map<string, LevelRecordV1>([
      ['cs-h-1', makeRec({ id: 'cs-h-1', firstWinSeq: 1, lastWinSeq: 1 })],
      ['cs-h-2', makeRec({ id: 'cs-h-2', firstWinSeq: 2, lastWinSeq: 2 })]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.continueTarget).toEqual({ kind: 'levels' });
    expect(progress.levels.get('cs-h-2')?.nextLevelId).toBeNull();
  });

  it('ignores records not present in the current catalog (safe rollback)', () => {
    const records = new Map<string, LevelRecordV1>([
      ['cs-e-1', makeRec({ id: 'cs-e-1', firstWinSeq: 1, lastWinSeq: 1 })],
      ['cs-e-99', makeRec({ id: 'cs-e-99', firstWinSeq: 2, lastWinSeq: 2 })]
    ]);
    const progress = deriveProgress(makeCatalog(), records);
    expect(progress.totalDone).toBe(1);
    expect(progress.totalCount).toBe(6);
  });
});
