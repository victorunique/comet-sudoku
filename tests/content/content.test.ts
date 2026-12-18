import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkManifest } from '../../tools/content/check.js';

describe('content pipeline verification (GA-01)', () => {
  it('verifies all 90 official puzzles pass uniqueness, tier grading, baseline, and 10-seed trajectories', () => {
    const report = checkManifest(resolve('content/manifest.json'), resolve('content/baseline.json'), 10);
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.counts).toEqual({ easy: 30, medium: 30, hard: 30 });
  }, 60000);

  it('verifies the 95-level expansion fixture passes cleanly against the 90-level baseline', () => {
    const report = checkManifest(
      resolve('tests/fixtures/expansion-95/manifest.json'),
      resolve('content/baseline.json'),
      5
    );
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.counts).toEqual({ easy: 35, medium: 30, hard: 30 });
  }, 60000);

  it('rejects invalid packs (multi-solution, duplicate ID, missing ordinal)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'comet-invalid-'));
    try {
      const badPack = {
        schema: 1,
        packId: 'bad-01',
        packVersion: 1,
        difficulty: 'easy',
        levels: [
          { id: 'cs-dup', ordinal: 1, givens: '0'.repeat(81), sourceRef: 'test' },
          { id: 'cs-dup', ordinal: 3, givens: '0'.repeat(81), sourceRef: 'test' }
        ]
      };
      writeFileSync(join(dir, 'bad.json'), JSON.stringify(badPack));
      writeFileSync(
        join(dir, 'manifest.json'),
        JSON.stringify({ schema: 1, catalogVersion: '0', releaseId: 'bad', packs: ['bad.json'] })
      );
      const report = checkManifest(join(dir, 'manifest.json'), null, 1);
      expect(report.ok).toBe(false);
      expect(report.errors.some((e) => e.includes('Duplicate id'))).toBe(true);
      expect(report.errors.some((e) => e.includes('Not unique'))).toBe(true);
      expect(report.errors.some((e) => e.includes('Non-contiguous ordinal'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
