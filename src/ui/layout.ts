export type LayoutMode = 'compact-dual' | 'regular-dual' | 'single' | 'ultra-narrow';
export type KeypadMode = '5+4' | '1x9' | '3x3';

export interface LayoutMetrics {
  mode: LayoutMode;
  keypad: KeypadMode;
  boardSize: number;
  cellSize: number;
  isTabletNotes: boolean;
}

function selectMode(w: number, h: number): LayoutMode {
  if (w >= 568 && h < 640) return 'compact-dual';
  if (w >= 880 && h >= 640) return 'regular-dual';
  if (w >= 288) return 'single';
  return 'ultra-narrow';
}

function budgetForCompactDual(w: number, h: number): { availW: number; reservedH: number; cap: number } {
  const availW = w < 656 ? w - 16 - 16 - 248 : w - 48 - 28 - 267;
  const reservedH = h < 330 ? 32 : 42;
  return { availW, reservedH, cap: 450 };
}

function budgetForRegularDual(w: number): { availW: number; reservedH: number; cap: number } {
  const availW = w < 1120 ? w - 48 - 32 - 320 : w - 64 - 56 - 371;
  return { availW, reservedH: 204, cap: 630 };
}

function budgetForSingle(w: number, h: number): { availW: number; reservedH: number; cap: number } {
  if (w < 360 || h < 640) {
    const pad = Math.max(0, Math.min(16, (w - 288) / 2));
    return { availW: w - pad * 2, reservedH: 280, cap: 540 };
  }
  if (w >= 600 && h >= 648) {
    return { availW: w - 24, reservedH: 360, cap: 540 };
  }
  return { availW: w - 24, reservedH: 304, cap: 540 };
}

export function computeLayout(w: number, h: number): LayoutMetrics {
  const mode = selectMode(w, h);
  if (mode === 'ultra-narrow') {
    return { mode, keypad: '3x3', boardSize: 288, cellSize: 32, isTabletNotes: false };
  }
  const budget =
    mode === 'compact-dual'
      ? budgetForCompactDual(w, h)
      : mode === 'regular-dual'
        ? budgetForRegularDual(w)
        : budgetForSingle(w, h);
  const raw = Math.min(budget.cap, budget.availW, h - budget.reservedH);
  const boardSize = Math.max(288, 9 * Math.floor(raw / 9));
  const keypad: KeypadMode = mode === 'single' ? (w - 24 >= 460 ? '1x9' : '5+4') : '3x3';
  return {
    mode,
    keypad,
    boardSize,
    cellSize: boardSize / 9,
    isTabletNotes: mode === 'single' && w >= 600
  };
}
