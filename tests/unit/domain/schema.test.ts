import { describe, expect, it } from 'vitest';
import {
  givensMatchSolution,
  isValidGrid,
  isValidSolution,
  parseCatalog,
  parseLevelRecord,
  parsePreferences,
  parseRuntimePack,
  parseSourcePack,
  validatePackMatchesRef
} from '../../../src/domain/schema.js';

const E1_GIVENS =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const E1_SOLUTION =
  '473815629158962473629347158236478591784159236591623784817596342965234817342781965';

describe('domain/schema', () => {
  it('validates 81-char grids and complete solutions', () => {
    expect(isValidGrid(E1_GIVENS)).toBe(true);
    expect(isValidGrid('0'.repeat(80))).toBe(false);
    expect(isValidGrid('a'.repeat(81))).toBe(false);

    expect(isValidSolution(E1_SOLUTION)).toBe(true);
    expect(isValidSolution(E1_GIVENS)).toBe(false);
    const dupSolution = '1' + E1_SOLUTION.slice(1);
    expect(isValidSolution(dupSolution)).toBe(false);

    expect(givensMatchSolution(E1_GIVENS, E1_SOLUTION)).toBe(true);
    const badGiven = '9' + E1_GIVENS.slice(1);
    expect(givensMatchSolution(badGiven, E1_SOLUTION)).toBe(false);
  });

  it('parses valid RuntimePack and rejects invalid shapes or answers', () => {
    const valid = {
      schema: 1,
      packId: 'fixture-easy',
      packVersion: 1,
      difficulty: 'easy',
      levels: [{ id: 'cs-900001', ordinal: 1, givens: E1_GIVENS, solution: E1_SOLUTION }]
    };
    const parsed = parseRuntimePack(valid);
    expect(parsed.ok).toBe(true);

    expect(parseRuntimePack(null).ok).toBe(false);
    expect(parseRuntimePack({ ...valid, schema: 2 }).ok).toBe(false);
    expect(parseRuntimePack({ ...valid, difficulty: 'expert' }).ok).toBe(false);
    expect(parseRuntimePack({ ...valid, levels: [] }).ok).toBe(false);
    expect(
      parseRuntimePack({
        ...valid,
        levels: [{ id: 'cs-900001', ordinal: 1, givens: E1_GIVENS, solution: E1_GIVENS }]
      }).ok
    ).toBe(false);
  });

  it('parses SourcePack and rejects missing sourceRef', () => {
    const valid = {
      schema: 1,
      packId: 'easy-01',
      packVersion: 1,
      difficulty: 'easy',
      levels: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS, sourceRef: 'gen:v1:seed1' }]
    };
    expect(parseSourcePack(valid).ok).toBe(true);
    expect(
      parseSourcePack({
        ...valid,
        levels: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS, sourceRef: '' }]
      }).ok
    ).toBe(false);
  });

  it('parses Catalog and enforces /packs/ URLs, unique IDs, and continuous ordinals', () => {
    const valid = {
      schema: 1,
      catalogVersion: '1.0.0',
      releaseId: 'rel-1',
      packs: [
        {
          packId: 'easy-01',
          packVersion: 1,
          difficulty: 'easy',
          url: '/packs/easy-01.abc123.json',
          entries: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS }]
        }
      ]
    };
    expect(parseCatalog(valid).ok).toBe(true);

    // Reject external URL
    expect(
      parseCatalog({
        ...valid,
        packs: [{ ...valid.packs[0], url: 'https://evil.example/pack.json' }]
      }).ok
    ).toBe(false);

    // Reject path traversal
    expect(
      parseCatalog({
        ...valid,
        packs: [{ ...valid.packs[0], url: '/packs/../secret.json' }]
      }).ok
    ).toBe(false);

    // Reject duplicate ID
    expect(
      parseCatalog({
        ...valid,
        packs: [
          {
            ...valid.packs[0],
            entries: [
              { id: 'cs-000001', ordinal: 1, givens: E1_GIVENS },
              { id: 'cs-000001', ordinal: 2, givens: E1_GIVENS }
            ]
          }
        ]
      }).ok
    ).toBe(false);

    // Reject non-contiguous ordinal
    expect(
      parseCatalog({
        ...valid,
        packs: [
          {
            ...valid.packs[0],
            entries: [{ id: 'cs-000001', ordinal: 2, givens: E1_GIVENS }]
          }
        ]
      }).ok
    ).toBe(false);
  });

  it('validates RuntimePack against PackRef', () => {
    const ref = {
      packId: 'easy-01',
      packVersion: 1,
      difficulty: 'easy' as const,
      url: '/packs/easy-01.json',
      entries: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS }]
    };
    const pack = {
      schema: 1 as const,
      packId: 'easy-01',
      packVersion: 1,
      difficulty: 'easy' as const,
      levels: [{ id: 'cs-000001', ordinal: 1, givens: E1_GIVENS, solution: E1_SOLUTION }]
    };
    expect(validatePackMatchesRef(pack, ref)).toBe(true);
    expect(validatePackMatchesRef({ ...pack, packVersion: 2 }, ref)).toBe(false);
    expect(
      validatePackMatchesRef(
        { ...pack, levels: [{ id: 'cs-000001', ordinal: 2, givens: E1_GIVENS, solution: E1_SOLUTION }] },
        ref
      )
    ).toBe(false);
  });

  it('parses LevelRecordV1 and PreferencesV1 with narrow checks', () => {
    const validRec = {
      schema: 1,
      id: 'cs-000001',
      givens: E1_GIVENS,
      rev: 1,
      firstWinSeq: null,
      lastWinSeq: null,
      active: {
        attemptId: 'att-1',
        entries: '0'.repeat(81),
        notes: Array.from({ length: 81 }, () => 0),
        lastPlayedSeq: 1
      }
    };
    expect(parseLevelRecord(validRec).kind).toBe('ok');
    expect(parseLevelRecord({ ...validRec, schema: 2 }).kind).toBe('future');
    expect(parseLevelRecord({ ...validRec, rev: -1 }).kind).toBe('corrupt');

    // Reject non-zero entry on a given cell
    const badEntries = '4' + '0'.repeat(80);
    expect(
      parseLevelRecord({
        ...validRec,
        active: { ...validRec.active, entries: badEntries }
      }).kind
    ).toBe('corrupt');

    // Reject note on a given cell
    const badNotes = Array.from({ length: 81 }, (_, i) => (i === 0 ? 1 : 0));
    expect(
      parseLevelRecord({
        ...validRec,
        active: { ...validRec.active, notes: badNotes }
      }).kind
    ).toBe('corrupt');

    expect(parsePreferences({ schema: 1, theme: 'dark', tutorialSeen: true }).kind).toBe('ok');
    expect(parsePreferences({ schema: 2, theme: null, tutorialSeen: false }).kind).toBe('future');
    expect(parsePreferences({ schema: 1, theme: 'neon', tutorialSeen: false }).kind).toBe('corrupt');
    expect(parsePreferences({ schema: 1, theme: 'light', tutorialSeen: 'yes' }).kind).toBe('corrupt');
    expect(parsePreferences('not-an-object').kind).toBe('corrupt');
    expect(parseLevelRecord({ ...validRec, schema: 0 }).kind).toBe('corrupt');
    expect(parseLevelRecord({ ...validRec, active: null }).kind).toBe('ok');
    expect(parseLevelRecord({ ...validRec, active: 'bad' }).kind).toBe('corrupt');
    expect(parseCatalog({ schema: 1, catalogVersion: '', releaseId: 'r', packs: [] }).ok).toBe(false);
    expect(parseSourcePack({ schema: 1, packId: '', packVersion: 1, difficulty: 'easy', levels: [] }).ok).toBe(false);
  });
});
