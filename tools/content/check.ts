import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseSourcePack } from '../../src/domain/schema.js';
import type { Difficulty, SourcePack } from '../../src/domain/types.js';
import {
  type BaselineEntry,
  type ContentManifest,
  canonicalRelabel,
  verifySinglePuzzle
} from './shared.js';

export interface CheckReport {
  ok: boolean;
  counts: Record<Difficulty, number>;
  errors: string[];
  packs: SourcePack[];
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function checkBaseline(packs: SourcePack[], baselinePath: string | null, errors: string[]): void {
  if (!baselinePath || !existsSync(baselinePath)) return;
  const baseline = readJson(baselinePath) as BaselineEntry[];
  const byId = new Map<string, { difficulty: Difficulty; ordinal: number; givens: string }>();
  for (const p of packs) {
    for (const lv of p.levels) {
      byId.set(lv.id, { difficulty: p.difficulty, ordinal: lv.ordinal, givens: lv.givens });
    }
  }
  for (const entry of baseline) {
    const cur = byId.get(entry.id);
    if (!cur) {
      errors.push(`Baseline level missing: ${entry.id}`);
    } else if (
      cur.difficulty !== entry.difficulty ||
      cur.ordinal !== entry.ordinal ||
      cur.givens !== entry.givens
    ) {
      errors.push(`Baseline level mutated: ${entry.id}`);
    }
  }
}

function checkOrdinalsAndCounts(
  ordinals: Record<Difficulty, number[]>,
  expected: Record<Difficulty, number> | undefined,
  errors: string[]
): void {
  const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
  for (const diff of diffs) {
    const sorted = [...ordinals[diff]].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) {
        errors.push(`Non-contiguous ordinal in ${diff} at position ${i + 1}`);
        break;
      }
    }
    if (expected && sorted.length !== expected[diff]) {
      errors.push(`Expected ${expected[diff]} ${diff} levels, got ${sorted.length}`);
    }
  }
}

function validatePackLevels(
  pack: SourcePack,
  seenIds: Set<string>,
  seenGrids: Set<string>,
  seenCanon: Set<string>,
  ordinals: Record<Difficulty, number[]>,
  seedCount: number,
  errors: string[]
): void {
  for (const lv of pack.levels) {
    if (seenIds.has(lv.id)) errors.push(`Duplicate id: ${lv.id}`);
    seenIds.add(lv.id);
    if (seenGrids.has(lv.givens)) errors.push(`Duplicate grid: ${lv.id}`);
    seenGrids.add(lv.givens);
    const canon = canonicalRelabel(lv.givens);
    if (seenCanon.has(canon)) errors.push(`Relabeled duplicate grid: ${lv.id}`);
    seenCanon.add(canon);
    ordinals[pack.difficulty].push(lv.ordinal);
    const res = verifySinglePuzzle(lv.givens, pack.difficulty, lv.ordinal, seedCount);
    if (!res.ok) errors.push(`${lv.id} (${pack.difficulty} ${lv.ordinal}): ${res.error}`);
  }
}

interface CheckContext {
  seenIds: Set<string>;
  seenGrids: Set<string>;
  seenCanon: Set<string>;
  ordinals: Record<Difficulty, number[]>;
  errors: string[];
  packs: SourcePack[];
}

function createCheckContext(): CheckContext {
  return {
    seenIds: new Set(),
    seenGrids: new Set(),
    seenCanon: new Set(),
    ordinals: { easy: [], medium: [], hard: [] },
    errors: [],
    packs: []
  };
}

export function checkManifest(
  manifestPath: string,
  baselinePath: string | null = null,
  seedCount = 10
): CheckReport {
  const manifest = readJson(manifestPath) as ContentManifest;
  const baseDir = dirname(manifestPath);
  const ctx = createCheckContext();

  for (const rel of manifest.packs) {
    const parsed = parseSourcePack(readJson(resolve(baseDir, rel)));
    if (!parsed.ok) {
      ctx.errors.push(`Pack ${rel}: ${parsed.error}`);
      continue;
    }
    ctx.packs.push(parsed.value);
    validatePackLevels(parsed.value, ctx.seenIds, ctx.seenGrids, ctx.seenCanon, ctx.ordinals, seedCount, ctx.errors);
  }
  checkOrdinalsAndCounts(ctx.ordinals, manifest.expectedCounts, ctx.errors);
  checkBaseline(ctx.packs, baselinePath, ctx.errors);

  return {
    ok: ctx.errors.length === 0,
    counts: { easy: ctx.ordinals.easy.length, medium: ctx.ordinals.medium.length, hard: ctx.ordinals.hard.length },
    errors: ctx.errors,
    packs: ctx.packs
  };
}

function isDirectRun(): boolean {
  return process.argv[1]?.endsWith('check.ts') ?? false;
}

if (isDirectRun()) {
  const manifestArg = process.argv[2] ?? 'content/manifest.json';
  const baselineArg = process.argv[3] ?? 'content/baseline.json';
  const report = checkManifest(resolve(manifestArg), resolve(baselineArg));
  console.log(JSON.stringify({ ok: report.ok, counts: report.counts, errorCount: report.errors.length }, null, 2));
  if (!report.ok) {
    for (const err of report.errors) console.error('ERROR:', err);
    process.exitCode = 1;
  }
}
