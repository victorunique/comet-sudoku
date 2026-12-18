import type { Grid } from './types.js';
import { ALL_CANDIDATES, cellBox, cellCol, cellRow, digitBit, popcount, readNum } from './units.js';
import { isValidGrid } from './schema.js';

export interface UniquenessResult {
  count: 0 | 1 | 2;
  solution: Grid | null;
  timedOut: boolean;
}

interface SearchState {
  board: number[];
  rowUsed: number[];
  colUsed: number[];
  boxUsed: number[];
  count: number;
  solution: Grid | null;
  nodes: number;
  maxNodes: number;
  timedOut: boolean;
}

function tryPlaceInitial(state: SearchState, cell: number, digit: number): boolean {
  const bit = digitBit(digit);
  const r = cellRow(cell);
  const c = cellCol(cell);
  const b = cellBox(cell);
  const used = readNum(state.rowUsed, r) | readNum(state.colUsed, c) | readNum(state.boxUsed, b);
  if ((used & bit) !== 0) return false;
  state.board[cell] = digit;
  state.rowUsed[r] = readNum(state.rowUsed, r) | bit;
  state.colUsed[c] = readNum(state.colUsed, c) | bit;
  state.boxUsed[b] = readNum(state.boxUsed, b) | bit;
  return true;
}

function initSearchState(grid: Grid, maxNodes: number): SearchState | null {
  const state: SearchState = {
    board: new Array<number>(81).fill(0),
    rowUsed: new Array<number>(9).fill(0),
    colUsed: new Array<number>(9).fill(0),
    boxUsed: new Array<number>(9).fill(0),
    count: 0,
    solution: null,
    nodes: 0,
    maxNodes,
    timedOut: false
  };
  for (let i = 0; i < 81; i++) {
    const d = Number(grid[i]);
    if (d !== 0 && !tryPlaceInitial(state, i, d)) return null;
  }
  return state;
}

function selectMrvCell(state: SearchState): { cell: number; mask: number } {
  let bestCell = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (state.board[i] !== 0) continue;
    const used =
      readNum(state.rowUsed, cellRow(i)) |
      readNum(state.colUsed, cellCol(i)) |
      readNum(state.boxUsed, cellBox(i));
    const mask = ALL_CANDIDATES & ~used;
    const cnt = popcount(mask);
    if (cnt === 0) return { cell: i, mask: 0 };
    if (cnt < bestCount) {
      bestCount = cnt;
      bestCell = i;
      bestMask = mask;
      if (cnt === 1) break;
    }
  }
  return { cell: bestCell, mask: bestMask };
}

function placeAndSearch(state: SearchState, cell: number, digit: number): void {
  const bit = digitBit(digit);
  const r = cellRow(cell);
  const c = cellCol(cell);
  const b = cellBox(cell);
  state.board[cell] = digit;
  state.rowUsed[r] = readNum(state.rowUsed, r) | bit;
  state.colUsed[c] = readNum(state.colUsed, c) | bit;
  state.boxUsed[b] = readNum(state.boxUsed, b) | bit;
  dfs(state);
  state.board[cell] = 0;
  state.rowUsed[r] = readNum(state.rowUsed, r) & ~bit;
  state.colUsed[c] = readNum(state.colUsed, c) & ~bit;
  state.boxUsed[b] = readNum(state.boxUsed, b) & ~bit;
}

function branchCell(state: SearchState, cell: number, mask: number): void {
  for (let d = 1; d <= 9; d++) {
    if ((mask & digitBit(d)) !== 0) {
      placeAndSearch(state, cell, d);
      if (state.count >= 2 || state.timedOut) return;
    }
  }
}

function dfs(state: SearchState): void {
  if (state.count >= 2 || state.timedOut) return;
  state.nodes++;
  if (state.nodes > state.maxNodes) {
    state.timedOut = true;
    return;
  }
  const { cell, mask } = selectMrvCell(state);
  if (cell === -1) {
    state.count++;
    if (state.solution === null) state.solution = state.board.join('');
    return;
  }
  if (mask !== 0) branchCell(state, cell, mask);
}

export function countSolutions(grid: Grid, maxNodes = 250000): UniquenessResult {
  if (!isValidGrid(grid)) return { count: 0, solution: null, timedOut: false };
  const state = initSearchState(grid, maxNodes);
  if (!state) return { count: 0, solution: null, timedOut: false };
  dfs(state);
  const count = state.count >= 2 ? 2 : (state.count as 0 | 1);
  return { count, solution: state.solution, timedOut: state.timedOut };
}
