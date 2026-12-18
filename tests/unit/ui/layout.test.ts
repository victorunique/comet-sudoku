import { describe, expect, it } from 'vitest';
import { computeLayout } from '../../../src/ui/layout.js';

describe('ui/layout (UI-UX §10.1-10.3)', () => {
  const checkpoints: Array<{ w: number; h: number; mode: string; keypad: string; minBoard: number }> = [
    { w: 320, h: 568, mode: 'single', keypad: '5+4', minBoard: 288 },
    { w: 360, h: 640, mode: 'single', keypad: '5+4', minBoard: 324 },
    { w: 390, h: 844, mode: 'single', keypad: '5+4', minBoard: 360 },
    { w: 414, h: 896, mode: 'single', keypad: '5+4', minBoard: 387 },
    { w: 568, h: 320, mode: 'compact-dual', keypad: '3x3', minBoard: 288 },
    { w: 667, h: 375, mode: 'compact-dual', keypad: '3x3', minBoard: 324 },
    { w: 768, h: 1024, mode: 'single', keypad: '1x9', minBoard: 540 },
    { w: 820, h: 600, mode: 'compact-dual', keypad: '3x3', minBoard: 450 },
    { w: 1024, h: 768, mode: 'regular-dual', keypad: '3x3', minBoard: 558 },
    { w: 1366, h: 768, mode: 'regular-dual', keypad: '3x3', minBoard: 558 },
    { w: 1920, h: 1080, mode: 'regular-dual', keypad: '3x3', minBoard: 630 }
  ];

  it('computes exact integer-multiple board sizes >= 288 and cells >= 32 across all standard viewports', () => {
    for (const cp of checkpoints) {
      const res = computeLayout(cp.w, cp.h);
      expect(res.mode, `${cp.w}x${cp.h}`).toBe(cp.mode);
      expect(res.keypad, `${cp.w}x${cp.h}`).toBe(cp.keypad);
      expect(res.boardSize % 9, `${cp.w}x${cp.h}`).toBe(0);
      expect(res.boardSize, `${cp.w}x${cp.h}`).toBeGreaterThanOrEqual(cp.minBoard);
      expect(res.cellSize, `${cp.w}x${cp.h}`).toBeGreaterThanOrEqual(32);
    }
  });

  it('activates ultra-narrow fallback when width < 288 while preserving 32px cell minimum', () => {
    const res = computeLayout(260, 520);
    expect(res.mode).toBe('ultra-narrow');
    expect(res.boardSize).toBe(288);
    expect(res.cellSize).toBe(32);
    expect(res.keypad).toBe('3x3');
  });
});
