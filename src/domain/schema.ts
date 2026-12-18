import type {
  ActiveAttemptRecord,
  Catalog,
  CatalogEntry,
  Difficulty,
  Grid,
  LevelRecordV1,
  PackRef,
  PreferencesV1,
  RuntimeLevel,
  RuntimePack,
  SourceLevel,
  SourcePack
} from './types.js';
import { ALL_CANDIDATES, UNITS, digitBit } from './units.js';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };
export type RecordParseResult<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'future'; schema: number }
  | { kind: 'corrupt'; error: string };

const GRID_RE = /^[0-9]{81}$/;
const SOLUTION_RE = /^[1-9]{81}$/;
const PACK_URL_RE = /^\/packs\/[a-zA-Z0-9._-]+\.json$/;
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1;
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === 'string' && (DIFFICULTIES as readonly string[]).includes(v);
}

export function isValidGrid(value: unknown): value is Grid {
  return typeof value === 'string' && GRID_RE.test(value);
}

export function isValidSolution(value: unknown): value is Grid {
  if (typeof value !== 'string' || !SOLUTION_RE.test(value)) return false;
  for (const unit of UNITS) {
    let mask = 0;
    for (const c of unit.cells) mask |= digitBit(Number(value[c]));
    if (mask !== ALL_CANDIDATES) return false;
  }
  return true;
}

export function givensMatchSolution(givens: Grid, solution: Grid): boolean {
  if (!isValidGrid(givens) || !isValidSolution(solution)) return false;
  for (let i = 0; i < 81; i++) {
    if (givens[i] !== '0' && givens[i] !== solution[i]) return false;
  }
  return true;
}

function parseSourceLevel(raw: unknown): SourceLevel | null {
  if (!isRecord(raw)) return null;
  const { id, ordinal, givens, sourceRef } = raw;
  const valid =
    isNonEmptyString(id) && isPositiveInt(ordinal) && isValidGrid(givens) && isNonEmptyString(sourceRef);
  return valid ? { id, ordinal, givens, sourceRef } : null;
}

function parsePackHeader(raw: unknown): { packId: string; packVersion: number; difficulty: Difficulty; levels: unknown[] } | null {
  if (!isRecord(raw) || raw['schema'] !== 1) return null;
  const { packId, packVersion, difficulty, levels } = raw;
  if (!isNonEmptyString(packId) || !isPositiveInt(packVersion) || !isDifficulty(difficulty)) return null;
  if (!Array.isArray(levels) || levels.length === 0) return null;
  return { packId, packVersion, difficulty, levels };
}

export function parseSourcePack(raw: unknown): ParseResult<SourcePack> {
  const header = parsePackHeader(raw);
  if (!header) return { ok: false, error: 'Invalid source pack header' };
  const parsed: SourceLevel[] = [];
  for (const item of header.levels) {
    const lv = parseSourceLevel(item);
    if (!lv) return { ok: false, error: 'Invalid source level' };
    parsed.push(lv);
  }
  return {
    ok: true,
    value: { schema: 1, packId: header.packId, packVersion: header.packVersion, difficulty: header.difficulty, levels: parsed }
  };
}

function parseRuntimeLevel(raw: unknown): RuntimeLevel | null {
  if (!isRecord(raw)) return null;
  const { id, ordinal, givens, solution } = raw;
  if (!isNonEmptyString(id) || !isPositiveInt(ordinal) || !isValidGrid(givens) || !isValidSolution(solution)) {
    return null;
  }
  return givensMatchSolution(givens, solution) ? { id, ordinal, givens, solution } : null;
}

export function parseRuntimePack(raw: unknown): ParseResult<RuntimePack> {
  const header = parsePackHeader(raw);
  if (!header) return { ok: false, error: 'Invalid runtime pack header' };
  const parsed: RuntimeLevel[] = [];
  for (const item of header.levels) {
    const lv = parseRuntimeLevel(item);
    if (!lv) return { ok: false, error: 'Invalid runtime level' };
    parsed.push(lv);
  }
  return {
    ok: true,
    value: { schema: 1, packId: header.packId, packVersion: header.packVersion, difficulty: header.difficulty, levels: parsed }
  };
}

function parseCatalogEntry(raw: unknown): CatalogEntry | null {
  if (!isRecord(raw)) return null;
  const { id, ordinal, givens } = raw;
  return isNonEmptyString(id) && isPositiveInt(ordinal) && isValidGrid(givens) ? { id, ordinal, givens } : null;
}

function parseEntriesArray(raw: unknown): CatalogEntry[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const parsed: CatalogEntry[] = [];
  for (const item of raw) {
    const entry = parseCatalogEntry(item);
    if (!entry) return null;
    parsed.push(entry);
  }
  return parsed;
}

function parsePackRef(raw: unknown): PackRef | null {
  if (!isRecord(raw)) return null;
  const { packId, packVersion, difficulty, url, entries } = raw;
  if (!isNonEmptyString(packId) || !isPositiveInt(packVersion) || !isDifficulty(difficulty)) return null;
  if (typeof url !== 'string' || !PACK_URL_RE.test(url)) return null;
  const parsedEntries = parseEntriesArray(entries);
  return parsedEntries ? { packId, packVersion, difficulty, url, entries: parsedEntries } : null;
}

function checkContiguous(ordinals: number[], diff: Difficulty): string | null {
  const sorted = [...ordinals].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== i + 1) return `Non-contiguous ordinals in ${diff}`;
  }
  return null;
}

function validateCatalogIntegrity(packs: PackRef[]): string | null {
  const seenIds = new Set<string>();
  const ordinalsByDiff: Record<Difficulty, number[]> = { easy: [], medium: [], hard: [] };
  for (const pack of packs) {
    for (const entry of pack.entries) {
      if (seenIds.has(entry.id)) return `Duplicate level id: ${entry.id}`;
      seenIds.add(entry.id);
      ordinalsByDiff[pack.difficulty].push(entry.ordinal);
    }
  }
  for (const diff of DIFFICULTIES) {
    const err = checkContiguous(ordinalsByDiff[diff], diff);
    if (err) return err;
  }
  return null;
}

export function parseCatalog(raw: unknown): ParseResult<Catalog> {
  if (!isRecord(raw) || raw['schema'] !== 1) return { ok: false, error: 'Invalid catalog schema' };
  const { catalogVersion, releaseId, packs } = raw;
  if (!isNonEmptyString(catalogVersion) || !isNonEmptyString(releaseId) || !Array.isArray(packs)) {
    return { ok: false, error: 'Invalid catalog header' };
  }
  const parsedPacks: PackRef[] = [];
  for (const item of packs) {
    const ref = parsePackRef(item);
    if (!ref) return { ok: false, error: 'Invalid pack reference' };
    parsedPacks.push(ref);
  }
  const integrityError = validateCatalogIntegrity(parsedPacks);
  if (integrityError) return { ok: false, error: integrityError };
  return { ok: true, value: { schema: 1, catalogVersion, releaseId, packs: parsedPacks } };
}

export function validatePackMatchesRef(pack: RuntimePack, ref: PackRef): boolean {
  if (
    pack.packId !== ref.packId ||
    pack.packVersion !== ref.packVersion ||
    pack.difficulty !== ref.difficulty ||
    pack.levels.length !== ref.entries.length
  ) {
    return false;
  }
  return ref.entries.every((entry, i) => {
    const lv = pack.levels[i];
    return lv !== undefined && lv.id === entry.id && lv.ordinal === entry.ordinal && lv.givens === entry.givens;
  });
}

function isValidNoteValue(n: unknown, occupied: boolean): n is number {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > ALL_CANDIDATES) return false;
  return !occupied || n === 0;
}

function validateNotesArray(notes: unknown, givens: Grid, entries: Grid): number[] | null {
  if (!Array.isArray(notes) || notes.length !== 81) return null;
  const out: number[] = [];
  for (let i = 0; i < 81; i++) {
    const occupied = givens[i] !== '0' || entries[i] !== '0';
    const n = notes[i];
    if (!isValidNoteValue(n, occupied)) return null;
    out.push(n);
  }
  return out;
}

function parseActiveAttempt(raw: unknown, givens: Grid): ActiveAttemptRecord | null {
  if (!isRecord(raw)) return null;
  const { attemptId, entries, notes, lastPlayedSeq } = raw;
  if (!isNonEmptyString(attemptId) || !isValidGrid(entries) || !isNonNegInt(lastPlayedSeq)) return null;
  for (let i = 0; i < 81; i++) {
    if (givens[i] !== '0' && entries[i] !== '0') return null;
  }
  const validNotes = validateNotesArray(notes, givens, entries);
  return validNotes ? { attemptId, entries, notes: validNotes, lastPlayedSeq } : null;
}

function isNullableSeq(v: unknown): v is number | null {
  return v === null || isNonNegInt(v);
}

function checkRecordSchema(raw: unknown): { ok: true; rec: Record<string, unknown> } | RecordParseResult<never> {
  if (!isRecord(raw)) return { kind: 'corrupt', error: 'Not an object' };
  const schema = raw['schema'];
  if (typeof schema === 'number' && Number.isInteger(schema) && schema > 1) {
    return { kind: 'future', schema };
  }
  if (schema !== 1) return { kind: 'corrupt', error: 'Invalid schema' };
  return { ok: true, rec: raw };
}

export function parseLevelRecord(raw: unknown): RecordParseResult<LevelRecordV1> {
  const checked = checkRecordSchema(raw);
  if (!('ok' in checked)) return checked;
  const { id, givens, rev, firstWinSeq, lastWinSeq, active } = checked.rec;
  const fieldsOk =
    isNonEmptyString(id) &&
    isValidGrid(givens) &&
    isNonNegInt(rev) &&
    isNullableSeq(firstWinSeq) &&
    isNullableSeq(lastWinSeq);
  if (!fieldsOk) return { kind: 'corrupt', error: 'Invalid level record fields' };
  if (active === null) {
    return { kind: 'ok', value: { schema: 1, id, givens, rev, firstWinSeq, lastWinSeq, active: null } };
  }
  const parsedActive = parseActiveAttempt(active, givens);
  if (!parsedActive) return { kind: 'corrupt', error: 'Invalid active attempt' };
  return { kind: 'ok', value: { schema: 1, id, givens, rev, firstWinSeq, lastWinSeq, active: parsedActive } };
}

export function parsePreferences(raw: unknown): RecordParseResult<PreferencesV1> {
  const checked = checkRecordSchema(raw);
  if (!('ok' in checked)) return checked;
  const { theme, tutorialSeen } = checked.rec;
  if (theme !== null && theme !== 'light' && theme !== 'dark') {
    return { kind: 'corrupt', error: 'Invalid theme' };
  }
  if (typeof tutorialSeen !== 'boolean') return { kind: 'corrupt', error: 'Invalid tutorialSeen' };
  return { kind: 'ok', value: { schema: 1, theme, tutorialSeen } };
}
