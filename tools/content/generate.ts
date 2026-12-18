import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { countSolutions } from '../../src/domain/uniqueness.js';
import { ALL_CANDIDATES, cellBox, cellCol, cellRow, digitBit } from '../../src/domain/units.js';
import type { Difficulty, Grid, SourceLevel, SourcePack } from '../../src/domain/types.js';
import {
  GIVENS_RANGE,
  canonicalRelabel,
  checkDifficultyGrade,
  countGivens,
  hasSingleEmptyRow,
  makeRng,
  shuffleWithRng,
  verifyRandomTrajectories
} from './shared.js';

interface GenState {
  board: number[];
  rowUsed: number[];
  colUsed: number[];
  boxUsed: number[];
  rng: () => number;
}

function placeDigit(state: GenState, idx: number, digit: number): void {
  const bit = digitBit(digit);
  const r = cellRow(idx);
  const c = cellCol(idx);
  const b = cellBox(idx);
  state.board[idx] = digit;
  state.rowUsed[r] = (state.rowUsed[r] ?? 0) | bit;
  state.colUsed[c] = (state.colUsed[c] ?? 0) | bit;
  state.boxUsed[b] = (state.boxUsed[b] ?? 0) | bit;
}

function unplaceDigit(state: GenState, idx: number, digit: number): void {
  const bit = digitBit(digit);
  const r = cellRow(idx);
  const c = cellCol(idx);
  const b = cellBox(idx);
  state.board[idx] = 0;
  state.rowUsed[r] = (state.rowUsed[r] ?? 0) & ~bit;
  state.colUsed[c] = (state.colUsed[c] ?? 0) & ~bit;
  state.boxUsed[b] = (state.boxUsed[b] ?? 0) & ~bit;
}

function fillBoard(state: GenState, idx: number): boolean {
  if (idx === 81) return true;
  const used =
    (state.rowUsed[cellRow(idx)] ?? 0) |
    (state.colUsed[cellCol(idx)] ?? 0) |
    (state.boxUsed[cellBox(idx)] ?? 0);
  const avail = ALL_CANDIDATES & ~used;
  if (avail === 0) return false;
  for (const d of shuffleWithRng([1, 2, 3, 4, 5, 6, 7, 8, 9], state.rng)) {
    if ((avail & digitBit(d)) === 0) continue;
    placeDigit(state, idx, d);
    if (fillBoard(state, idx + 1)) return true;
    unplaceDigit(state, idx, d);
  }
  return false;
}

function generateCompleteSolution(rng: () => number): Grid {
  const state: GenState = {
    board: new Array<number>(81).fill(0),
    rowUsed: new Array<number>(9).fill(0),
    colUsed: new Array<number>(9).fill(0),
    boxUsed: new Array<number>(9).fill(0),
    rng
  };
  fillBoard(state, 0);
  return state.board.join('');
}

function tryDigCell(cells: string[], idx: number): boolean {
  const saved = cells[idx] ?? '0';
  cells[idx] = '0';
  const uniq = countSolutions(cells.join(''), 50000);
  if (uniq.count === 1 && !uniq.timedOut) return true;
  cells[idx] = saved;
  return false;
}

function digPuzzle(solution: Grid, targetGivens: number, protectRow0: boolean, rng: () => number): Grid {
  const cells = solution.split('');
  const order = shuffleWithRng(Array.from({ length: 81 }, (_, i) => i), rng);
  let givens = 81;
  if (protectRow0) {
    cells[Math.floor(rng() * 9)] = '0';
    givens--;
  }
  for (const idx of order) {
    if (givens <= targetGivens) break;
    if (cells[idx] === '0' || (protectRow0 && idx < 9)) continue;
    if (tryDigCell(cells, idx)) givens--;
  }
  return cells.join('');
}

function tryGenerateOne(
  difficulty: Difficulty,
  ordinal: number,
  seed: number,
  seenCanonical: ReadonlySet<string>
): { givens: Grid; solution: Grid; seed: number } | null {
  const rng = makeRng(seed);
  const solution = generateCompleteSolution(rng);
  const [minG, maxG] = GIVENS_RANGE[difficulty];
  const targetGivens = minG + Math.floor(rng() * (maxG - minG + 1));
  const protectRow0 = difficulty === 'easy' && ordinal <= 3;
  const givens = digPuzzle(solution, targetGivens, protectRow0, rng);
  if (protectRow0 && !hasSingleEmptyRow(givens)) return null;
  const canon = canonicalRelabel(givens);
  if (seenCanonical.has(canon)) return null;
  if (!checkDifficultyGrade(givens, difficulty)) return null;
  if (verifyRandomTrajectories(givens, solution, difficulty, 10) !== null) return null;
  return { givens, solution, seed };
}

function findNextValid(
  difficulty: Difficulty,
  ordinal: number,
  seedRef: { value: number },
  seenCanonical: Set<string>
): { givens: Grid; seed: number } {
  for (;;) {
    seedRef.value++;
    const attempt = tryGenerateOne(difficulty, ordinal, seedRef.value, seenCanonical);
    if (attempt) {
      seenCanonical.add(canonicalRelabel(attempt.givens));
      return { givens: attempt.givens, seed: attempt.seed };
    }
  }
}

function generateBatch(
  difficulty: Difficulty,
  startOrdinal: number,
  count: number,
  idStart: number,
  seedBase: number,
  seenCanonical: Set<string>
): SourceLevel[] {
  const results: SourceLevel[] = [];
  const seedRef = { value: seedBase };
  for (let i = 0; i < count; i++) {
    const found = findNextValid(difficulty, startOrdinal + i, seedRef, seenCanonical);
    const idNum = String(idStart + i).padStart(6, '0');
    results.push({
      id: `cs-${idNum}`,
      ordinal: startOrdinal + i,
      givens: found.givens,
      sourceRef: `gen:comet-v1:${difficulty}:seed=${found.seed}:g=${countGivens(found.givens)}`
    });
  }
  return results;
}

function writeJson(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function writeDifficultyPacks(
  difficulty: Difficulty,
  levels: SourceLevel[],
  packDir: string
): string[] {
  const packPaths: string[] = [];
  for (let p = 0; p < levels.length; p += 10) {
    const chunk = levels.slice(p, p + 10);
    const num = String(Math.floor(p / 10) + 1).padStart(2, '0');
    const packId = `${difficulty}-${num}`;
    const pack: SourcePack = { schema: 1, packId, packVersion: 1, difficulty, levels: chunk };
    const relPath = `packs/${packId}.json`;
    writeJson(resolve(packDir, relPath), pack);
    packPaths.push(relPath);
  }
  return packPaths;
}

function writeMetadataFiles(
  contentRoot: string,
  allOfficial: Array<SourceLevel & { difficulty: Difficulty }>
): void {
  writeJson(
    resolve(contentRoot, 'baseline.json'),
    allOfficial.map(({ id, difficulty, ordinal, givens }) => ({ id, difficulty, ordinal, givens }))
  );
  writeJson(resolve(contentRoot, 'provenance.json'), {
    generator: 'tools/content/generate.ts',
    version: '1.0.0',
    license: 'original-self-generated',
    count: allOfficial.length,
    records: allOfficial.map(({ id, sourceRef }) => ({ id, sourceRef }))
  });
}

function writeOfficialFiles(
  easy: SourceLevel[],
  medium: SourceLevel[],
  hard: SourceLevel[]
): string[] {
  const contentRoot = resolve('content');
  const packPaths = [
    ...writeDifficultyPacks('easy', easy, contentRoot),
    ...writeDifficultyPacks('medium', medium, contentRoot),
    ...writeDifficultyPacks('hard', hard, contentRoot)
  ];
  writeJson(resolve(contentRoot, 'manifest.json'), {
    schema: 1,
    catalogVersion: '1.0.0',
    releaseId: 'ga-1.0.0',
    expectedCounts: { easy: 30, medium: 30, hard: 30 },
    packs: packPaths
  });
  const allOfficial = [
    ...easy.map((l) => ({ ...l, difficulty: 'easy' as const })),
    ...medium.map((l) => ({ ...l, difficulty: 'medium' as const })),
    ...hard.map((l) => ({ ...l, difficulty: 'hard' as const }))
  ];
  writeMetadataFiles(contentRoot, allOfficial);
  return packPaths;
}

function writeExpansionFixture(packPaths: string[], expansion: SourceLevel[]): void {
  const expPack: SourcePack = { schema: 1, packId: 'easy-04', packVersion: 1, difficulty: 'easy', levels: expansion };
  writeJson(resolve('tests/fixtures/expansion-95/easy-04.json'), expPack);
  writeJson(resolve('tests/fixtures/expansion-95/manifest.json'), {
    schema: 1,
    catalogVersion: '1.1.0-test',
    releaseId: 'test-95',
    expectedCounts: { easy: 35, medium: 30, hard: 30 },
    packs: [...packPaths.map((p) => `../../../content/${p}`), './easy-04.json']
  });
}

function main(): void {
  const seen = new Set<string>();
  const easy = generateBatch('easy', 1, 30, 1, 10000, seen);
  const medium = generateBatch('medium', 1, 30, 31, 200000, seen);
  const hard = generateBatch('hard', 1, 30, 61, 500000, seen);
  const expansion = generateBatch('easy', 31, 5, 91, 900000, seen);
  const packPaths = writeOfficialFiles(easy, medium, hard);
  writeExpansionFixture(packPaths, expansion);
  console.log('Done! Generated 90 official puzzles + 5 expansion test puzzles.');
}

main();
