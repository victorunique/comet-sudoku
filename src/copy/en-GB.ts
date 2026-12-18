import type { Difficulty, HintResult, ProofStep, Unit } from '../domain/types.js';
import { cellCol, cellRow, maskToDigits } from '../domain/units.js';

export const COPY = {
  appTitle: 'Comet Sudoku',
  tagline: 'One puzzle, one more star.',
  loadingApp: 'Getting your game ready...',
  tryAgain: 'Try Again',
  playForNow: 'Play for Now',
  levels: 'Levels',
  continue: 'Continue',
  nextLevel: 'Next Level',
  replay: 'Replay',
  settings: 'Settings',
  theme: 'Theme',
  light: 'Light',
  dark: 'Dark',
  howToPlay: 'How to Play',
  restartLevel: 'Restart Level',
  restartTitle: 'Restart this level?',
  restartBody: 'Your numbers and notes will be cleared. Your stars are safe.',
  keepPlaying: 'Keep Playing',
  restartConfirm: 'Restart',
  localOnlyNotice: 'Progress is saved in this browser on this device only.',
  localOnlyExtra: 'Clearing site data or ending a private session may remove it.',
  progressWontSave: "Progress won't be saved.",
  winTemporaryNotice: "Level complete. This progress won't be saved.",
  tabConflictTitle: 'This level changed in another tab.',
  tabConflictBody: 'Loading the saved game will discard your unsaved edits here.',
  loadSavedGame: 'Load Saved Game',
  keepPlayingHere: 'Keep Playing Here',
  futureVersionBanner: 'This save needs a newer version.',
  reload: 'Reload',
  packLoadError: "Couldn't load this level. Try again.",
  allComplete: 'All levels complete!',
  solvedAgain: 'Solved again!',
  newStar: 'You lit up a new star.',
  pickSquareFirst: 'Pick a square first.',
  fixedNumber: 'This number is fixed.',
  emptyForNotes: 'Pick an empty square for notes.',
  fullWithErrors: 'Nearly there. Check the marked squares.',
  noHintFound: "We couldn't find a hint. Try again.",
  checkSquareFirst: 'Check this square first.',
  clearIt: 'Clear It',
  explain: 'Explain',
  nextStep: 'Next Step',
  fillOne: 'Fill One',
  tutorialStep1: 'Each row needs 1 to 9, once each.',
  tutorialStep2: 'Use the same rule in each column and each box.',
  tutorialFirstMove: 'Tap the empty square. Then tap the missing number.',
  notesOnPrompt: 'Notes on. Tap to add or remove.',
  scrollBoardHint: 'Scroll to see the rest of the board.',
  undo: 'Undo',
  erase: 'Erase',
  notes: 'Notes',
  hint: 'Hint',
  next: 'Next',
  gotIt: 'Got It',
  skip: 'Skip',
  saving: 'Saving...'
} as const;

export function difficultyLabel(diff: Difficulty): string {
  if (diff === 'easy') return 'Easy';
  if (diff === 'medium') return 'Medium';
  return 'Hard';
}

export function levelTitle(diff: Difficulty, ordinal: number): string {
  return `${difficultyLabel(diff)} ${ordinal}`;
}

export function formatUnitName(unit: Unit): string {
  if (unit.kind === 'row') return unit.index === 0 ? 'the top row' : `row ${unit.index + 1}`;
  if (unit.kind === 'column') return `column ${unit.index + 1}`;
  return `box ${unit.index + 1}`;
}

export function formatCellCoords(cell: number): string {
  return `row ${cellRow(cell) + 1}, column ${cellCol(cell) + 1}`;
}

export function formatConflictMessage(units: readonly Unit[], digit: number | null): string {
  const first = units[0];
  if (!first) return COPY.fullWithErrors;
  const where = first.kind === 'box' ? `box ${first.index + 1}` : `${first.kind} ${first.index + 1}`;
  if (digit !== null && digit >= 1 && digit <= 9) {
    return `Two ${digit}s in ${where}.`;
  }
  return `Check the repeated numbers in ${where}.`;
}

export interface FormattedHint {
  text: string;
  action: 'none' | 'explain' | 'next_step' | 'fill_one' | 'clear_it';
  focusCells: number[];
  excludeCells: number[];
  units: Unit[];
}

function formatObservation(step: ProofStep): FormattedHint {
  const u = step.units[0];
  const where = u ? formatUnitName(u) : 'this area';
  if (step.kind === 'place' && step.rule === 'full') {
    return { text: `Which number is missing from ${where}?`, action: 'explain', focusCells: [step.move.cell], excludeCells: [], units: step.units };
  }
  if (step.kind === 'place') {
    return { text: `Look closely at ${formatCellCoords(step.move.cell)}. Which number fits?`, action: 'explain', focusCells: [step.move.cell], excludeCells: [], units: step.units };
  }
  return { text: `Look at ${where}. Can you spot which squares lock a number?`, action: 'explain', focusCells: step.evidence, excludeCells: [], units: step.units };
}

function formatRemovalStep(step: Extract<ProofStep, { kind: 'remove' }>, hasMore: boolean): FormattedHint {
  const action = hasMore ? 'next_step' : 'fill_one';
  const excludeCells = step.removals.map((r) => r.cell);
  if (step.rule === 'pair') {
    const digits = Array.from(new Set(step.removals.map((r) => r.digit))).sort((a, b) => a - b);
    const label = digits.length >= 2 ? `${digits[0]} and ${digits[1]}` : `${digits[0] ?? ''}`;
    return {
      text: `These two squares share a pair, so ${label} can't go in the other squares here.`,
      action,
      focusCells: step.evidence,
      excludeCells,
      units: step.units
    };
  }
  const digit = step.removals[0]?.digit ?? 1;
  const src = step.units[0] ? formatUnitName(step.units[0]) : 'this box';
  const dst = step.units[1] ? formatUnitName(step.units[1]) : 'this line';
  return {
    text: `In ${src}, ${digit} must go in ${dst}. So it can't go anywhere else in ${dst}.`,
    action,
    focusCells: step.evidence,
    excludeCells,
    units: step.units
  };
}

function formatPlaceStep(step: Extract<ProofStep, { kind: 'place' }>): FormattedHint {
  const { cell, digit } = step.move;
  const coords = formatCellCoords(cell);
  const where = step.units[0] ? formatUnitName(step.units[0]) : 'this area';
  let text = `Only ${digit} can fit in ${coords}.`;
  if (step.rule === 'full') text = `The only missing number in ${where} is ${digit}. It goes in ${coords}.`;
  else if (step.rule === 'hidden') text = `In ${where}, ${digit} can only go in ${coords}.`;
  return { text, action: 'fill_one', focusCells: [cell], excludeCells: [], units: step.units };
}

export function formatHintStage(result: HintResult, stage: number): FormattedHint {
  if (result.kind === 'conflict') {
    return {
      text: formatConflictMessage(result.units, null),
      action: 'none',
      focusCells: result.cells,
      excludeCells: [],
      units: result.units
    };
  }
  if (result.kind === 'mistake') {
    return {
      text: COPY.checkSquareFirst,
      action: 'clear_it',
      focusCells: [result.cell],
      excludeCells: [],
      units: []
    };
  }
  if (result.kind === 'unavailable' || result.steps.length === 0) {
    return { text: COPY.noHintFound, action: 'none', focusCells: [], excludeCells: [], units: [] };
  }
  if (stage === 0) return formatObservation(result.steps[0] as ProofStep);
  const idx = Math.min(stage - 1, result.steps.length - 1);
  const step = result.steps[idx] as ProofStep;
  return step.kind === 'remove'
    ? formatRemovalStep(step, idx < result.steps.length - 1)
    : formatPlaceStep(step);
}

function joinDigits(digits: number[]): string {
  if (digits.length === 1) return String(digits[0]);
  return `${digits.slice(0, -1).join(', ')} and ${digits[digits.length - 1]}`;
}

export function formatCellAriaLabel(
  cell: number,
  value: number,
  isGiven: boolean,
  notesMask: number,
  isConflict: boolean
): string {
  const pos = `Row ${cellRow(cell) + 1}, column ${cellCol(cell) + 1}`;
  if (value !== 0) {
    const role = isGiven ? 'fixed' : 'editable';
    const conflict = isConflict ? ', conflict' : '';
    return `${pos}, ${value}, ${role}${conflict}.`;
  }
  const notes = maskToDigits(notesMask);
  if (notes.length > 0) {
    return `${pos}, empty, notes ${joinDigits(notes)}.`;
  }
  return `${pos}, empty.`;
}
