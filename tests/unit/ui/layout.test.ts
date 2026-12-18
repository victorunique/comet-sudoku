import { describe, expect, it } from 'vitest';
import { computeLayout } from '../../../src/ui/layout.js';

describe('ui/layout (UI-UX §10.1-10.3)', () => {
  const exactCases: Array<{
    w: number;
    h: number;
    mode: string;
    keypad: string;
    boardSize: number;
    isTabletNotes: boolean;
  }> = [
    { w: 287, h: 520, mode: 'ultra-narrow', keypad: '3x3', boardSize: 288, isTabletNotes: false },
    { w: 288, h: 568, mode: 'single', keypad: '5+4', boardSize: 288, isTabletNotes: false },
    { w: 320, h: 568, mode: 'single', keypad: '5+4', boardSize: 288, isTabletNotes: false },
    { w: 359, h: 700, mode: 'single', keypad: '5+4', boardSize: 324, isTabletNotes: false },
    { w: 360, h: 640, mode: 'single', keypad: '5+4', boardSize: 333, isTabletNotes: false },
    { w: 390, h: 844, mode: 'single', keypad: '5+4', boardSize: 360, isTabletNotes: false },
    { w: 483, h: 844, mode: 'single', keypad: '5+4', boardSize: 459, isTabletNotes: false },
    { w: 484, h: 844, mode: 'single', keypad: '1x9', boardSize: 459, isTabletNotes: false },
    { w: 599, h: 900, mode: 'single', keypad: '1x9', boardSize: 540, isTabletNotes: false },
    { w: 600, h: 647, mode: 'single', keypad: '1x9', boardSize: 342, isTabletNotes: true },
    { w: 600, h: 648, mode: 'single', keypad: '1x9', boardSize: 288, isTabletNotes: true },
    { w: 768, h: 1024, mode: 'single', keypad: '1x9', boardSize: 540, isTabletNotes: true },
    { w: 568, h: 329, mode: 'compact-dual', keypad: '3x3', boardSize: 288, isTabletNotes: false },
    { w: 568, h: 330, mode: 'compact-dual', keypad: '3x3', boardSize: 288, isTabletNotes: false },
    { w: 655, h: 500, mode: 'compact-dual', keypad: '3x3', boardSize: 369, isTabletNotes: false },
    { w: 656, h: 500, mode: 'compact-dual', keypad: '3x3', boardSize: 306, isTabletNotes: false },
    { w: 667, h: 375, mode: 'compact-dual', keypad: '3x3', boardSize: 324, isTabletNotes: false },
    { w: 820, h: 600, mode: 'compact-dual', keypad: '3x3', boardSize: 450, isTabletNotes: false },
    { w: 879, h: 640, mode: 'single', keypad: '1x9', boardSize: 333, isTabletNotes: true },
    { w: 880, h: 640, mode: 'regular-dual', keypad: '3x3', boardSize: 432, isTabletNotes: false },
    { w: 1119, h: 900, mode: 'regular-dual', keypad: '3x3', boardSize: 630, isTabletNotes: false },
    { w: 1120, h: 900, mode: 'regular-dual', keypad: '3x3', boardSize: 621, isTabletNotes: false },
    { w: 1366, h: 768, mode: 'regular-dual', keypad: '3x3', boardSize: 558, isTabletNotes: false },
    { w: 1920, h: 1080, mode: 'regular-dual', keypad: '3x3', boardSize: 630, isTabletNotes: false }
  ];

  it('computes exact mode, keypad, boardSize, cellSize, and isTabletNotes at every boundary', () => {
    for (const c of exactCases) {
      const res = computeLayout(c.w, c.h);
      expect(res, `${c.w}x${c.h}`).toEqual({
        mode: c.mode,
        keypad: c.keypad,
        boardSize: c.boardSize,
        cellSize: c.boardSize / 9,
        isTabletNotes: c.isTabletNotes
      });
    }
  });
});
