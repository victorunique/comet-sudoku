import { formatCellAriaLabel, formatHintStage } from '../copy/en-GB.js';
import type { AppState, Command } from '../application/types.js';
import type { ProgressSummary, Unit } from '../domain/types.js';
import { cellBox, cellCol, cellRow, digitBit } from '../domain/units.js';

type DispatchFn = (cmd: Command) => void;

interface CellHighlightSets {
  peers: Set<number>;
  conflicts: Set<number>;
  hintUnits: Set<number>;
  hintFocus: Set<number>;
  hintExclude: Set<number>;
  matchDigit: number;
}

function unitContainsCell(unit: Unit, cell: number): boolean {
  if (unit.kind === 'row') return cellRow(cell) === unit.index;
  if (unit.kind === 'column') return cellCol(cell) === unit.index;
  return cellBox(cell) === unit.index;
}

function addPeerHighlights(selected: number | null, peers: Set<number>): void {
  if (selected === null) return;
  const r = cellRow(selected);
  const c = cellCol(selected);
  const b = cellBox(selected);
  for (let i = 0; i < 81; i++) {
    if (i !== selected && (cellRow(i) === r || cellCol(i) === c || cellBox(i) === b)) peers.add(i);
  }
}

function addHintHighlights(state: AppState, hl: CellHighlightSets): void {
  const { hint, level, attempt } = state.session;
  if (!hint || !level || !attempt) return;
  const formatted = formatHintStage(hint.result, hint.stage);
  for (const c of formatted.focusCells) hl.hintFocus.add(c);
  for (const c of formatted.excludeCells) hl.hintExclude.add(c);
  for (let i = 0; i < 81; i++) {
    if (formatted.units.some((u) => unitContainsCell(u, i))) hl.hintUnits.add(i);
  }
}

function addTutorialHighlights(step: 0 | 1 | 2, hl: CellHighlightSets): void {
  if (step === 1) {
    for (let c = 0; c < 9; c++) hl.hintUnits.add(c);
  } else if (step === 2) {
    for (let r = 0; r < 9; r++) hl.hintUnits.add(r * 9);
    for (let i = 0; i < 81; i++) {
      if (cellBox(i) === 4) hl.hintFocus.add(i);
    }
  }
}

function buildHighlights(state: AppState): CellHighlightSets {
  const { inspection, selected } = state.session;
  const hl: CellHighlightSets = {
    peers: new Set(),
    conflicts: new Set(inspection?.conflicts.cells ?? []),
    hintUnits: new Set(),
    hintFocus: new Set(),
    hintExclude: new Set(),
    matchDigit: selected !== null && inspection ? (inspection.values[selected] ?? 0) : 0
  };
  addPeerHighlights(selected, hl.peers);
  addHintHighlights(state, hl);
  addTutorialHighlights(state.tutorialStep, hl);
  return hl;
}

function renderCellNotes(el: HTMLButtonElement, mask: number, noteFontPx: number): void {
  let html = '<span class="cell-notes">';
  for (let d = 1; d <= 9; d++) {
    const show = (mask & digitBit(d)) !== 0 ? String(d) : '';
    html += `<span class="note-slot" style="font-size:${noteFontPx}px">${show}</span>`;
  }
  html += '</span>';
  el.innerHTML = html;
}

function computeNextFocusCell(current: number, key: string): number | null {
  const r = cellRow(current);
  const c = cellCol(current);
  switch (key) {
    case 'ArrowUp':
      return Math.max(0, r - 1) * 9 + c;
    case 'ArrowDown':
      return Math.min(8, r + 1) * 9 + c;
    case 'ArrowLeft':
      return r * 9 + Math.max(0, c - 1);
    case 'ArrowRight':
      return r * 9 + Math.min(8, c + 1);
    case 'Home':
      return r * 9;
    case 'End':
      return r * 9 + 8;
    default:
      return null;
  }
}

export class BoardView {
  readonly root: HTMLDivElement;
  private readonly cells: HTMLButtonElement[] = [];
  private readonly dispatch: DispatchFn;

  constructor(dispatch: DispatchFn) {
    this.dispatch = dispatch;
    this.root = document.createElement('div');
    this.root.className = 'sudoku-grid';
    this.root.setAttribute('role', 'grid');
    this.root.setAttribute('aria-label', 'Sudoku board');
    this.buildFixedGrid();
  }

  private buildFixedGrid(): void {
    for (let r = 0; r < 9; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'sudoku-row';
      rowEl.setAttribute('role', 'row');
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'sudoku-cell';
        cell.setAttribute('role', 'gridcell');
        cell.dataset['cell'] = String(idx);
        cell.dataset['row'] = String(r);
        cell.dataset['col'] = String(c);
        cell.tabIndex = idx === 0 ? 0 : -1;
        cell.addEventListener('click', () => this.dispatch({ type: 'SELECT', cell: idx }));
        cell.addEventListener('keydown', (ev) => this.handleKeyDown(ev, idx));
        this.cells.push(cell);
        rowEl.appendChild(cell);
      }
      this.root.appendChild(rowEl);
    }
  }

  private handleKeyDown(ev: KeyboardEvent, idx: number): void {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const next = computeNextFocusCell(idx, ev.key);
    if (next !== null) {
      ev.preventDefault();
      this.dispatch({ type: 'SELECT', cell: next });
      this.cells[next]?.focus();
      return;
    }
    if (ev.key >= '1' && ev.key <= '9') {
      ev.preventDefault();
      this.dispatch({ type: 'SELECT', cell: idx });
      this.dispatch({ type: 'DIGIT', digit: Number(ev.key) });
      return;
    }
    if (ev.key === 'Backspace' || ev.key === 'Delete') {
      ev.preventDefault();
      this.dispatch({ type: 'SELECT', cell: idx });
      this.dispatch({ type: 'ERASE' });
    }
  }

  private buildHintClasses(idx: number, hl: CellHighlightSets): string[] {
    const out: string[] = [];
    if (hl.hintUnits.has(idx)) out.push('is-hint-unit');
    if (hl.hintFocus.has(idx)) out.push('is-hint-focus');
    if (hl.hintExclude.has(idx)) out.push('is-hint-exclude');
    return out;
  }

  private buildCellClassName(
    idx: number,
    isGiven: boolean,
    val: number,
    isSelected: boolean,
    hl: CellHighlightSets
  ): string {
    const classes = ['sudoku-cell', ...this.buildHintClasses(idx, hl)];
    if (isGiven) classes.push('is-given');
    else if (val !== 0) classes.push('is-player');
    if (hl.peers.has(idx)) classes.push('is-peer');
    if (val !== 0 && hl.matchDigit === val && !isSelected) classes.push('is-match');
    if (isSelected) classes.push('is-selected');
    if (hl.conflicts.has(idx)) classes.push('is-conflict');
    return classes.join(' ');
  }

  private renderCellContent(cellEl: HTMLButtonElement, val: number, noteMask: number, cellSize: number): void {
    if (val !== 0) {
      cellEl.innerHTML = `<span class="cell-digit" style="font-size:${Math.max(18, Math.round(cellSize * 0.58))}px">${val}</span>`;
    } else if (noteMask !== 0) {
      renderCellNotes(cellEl, noteMask, Math.max(9, Math.round(cellSize * 0.27)));
    } else {
      cellEl.textContent = '';
    }
  }

  private updateSingleCell(
    cellEl: HTMLButtonElement,
    idx: number,
    state: AppState,
    hl: CellHighlightSets,
    cellSize: number
  ): void {
    const { level, attempt, inspection, selected } = state.session;
    if (!level || !attempt || !inspection) return;
    const isGiven = level.givens[idx] !== '0';
    const val = inspection.values[idx] ?? 0;
    const noteMask = attempt.notes[idx] ?? 0;
    const isSelected = selected === idx;
    cellEl.className = this.buildCellClassName(idx, isGiven, val, isSelected, hl);
    cellEl.tabIndex = idx === (selected ?? 0) ? 0 : -1;
    cellEl.setAttribute('aria-readonly', isGiven ? 'true' : 'false');
    cellEl.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    cellEl.setAttribute('aria-label', formatCellAriaLabel(idx, val, isGiven, noteMask, hl.conflicts.has(idx)));
    this.renderCellContent(cellEl, val, noteMask, cellSize);
  }

  render(state: AppState & { progress: ProgressSummary }, boardSize: number): void {
    this.root.style.width = `${boardSize}px`;
    this.root.style.height = `${boardSize}px`;
    const hl = buildHighlights(state);
    const cellSize = boardSize / 9;
    for (let i = 0; i < 81; i++) {
      const cellEl = this.cells[i];
      if (cellEl) this.updateSingleCell(cellEl, i, state, hl, cellSize);
    }
  }
}
