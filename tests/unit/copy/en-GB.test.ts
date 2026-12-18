import { describe, expect, it } from 'vitest';
import {
  COPY,
  difficultyLabel,
  formatCellAriaLabel,
  formatConflictMessage,
  formatHintStage,
  levelTitle
} from '../../../src/copy/en-GB.js';
import type { HintResult } from '../../../src/domain/types.js';
import { digitBit } from '../../../src/domain/units.js';

describe('copy/en-GB', () => {
  it('never leaks the target digit during observation stage (stage 0) of a proof hint', () => {
    const proof: HintResult = {
      kind: 'proof',
      steps: [
        {
          kind: 'place',
          rule: 'full',
          evidence: [0, 1, 3, 4, 5, 6, 7, 8],
          units: [{ kind: 'row', index: 0 }],
          move: { cell: 2, digit: 3 }
        }
      ]
    };
    const stage0 = formatHintStage(proof, 0);
    expect(stage0.text).not.toContain('3');
    expect(stage0.action).toBe('explain');

    const stage1 = formatHintStage(proof, 1);
    expect(stage1.text).toContain('3');
    expect(stage1.action).toBe('fill_one');
  });

  it('formats multi-step pair removal and final placement without leaking early', () => {
    const proof: HintResult = {
      kind: 'proof',
      steps: [
        {
          kind: 'remove',
          rule: 'pair',
          evidence: [19, 24],
          units: [{ kind: 'row', index: 2 }],
          removals: [{ cell: 20, digit: 6 }]
        },
        {
          kind: 'place',
          rule: 'naked',
          evidence: [20],
          units: [{ kind: 'row', index: 2 }],
          move: { cell: 20, digit: 9 }
        }
      ]
    };
    const s0 = formatHintStage(proof, 0);
    expect(s0.text).not.toContain('9');
    expect(s0.action).toBe('explain');

    const s1 = formatHintStage(proof, 1);
    expect(s1.text).not.toContain('9');
    expect(s1.action).toBe('next_step');

    const s2 = formatHintStage(proof, 2);
    expect(s2.text).toContain('9');
    expect(s2.action).toBe('fill_one');
  });

  it('formats ARIA cell labels and conflict messages in British English', () => {
    expect(formatCellAriaLabel(1, 7, true, 0, false)).toBe('Row 1, column 2, 7, fixed.');
    expect(formatCellAriaLabel(13, 6, false, 0, false)).toBe('Row 2, column 5, 6, editable.');
    expect(formatCellAriaLabel(38, 0, false, digitBit(2) | digitBit(4), false)).toBe(
      'Row 5, column 3, empty, notes 2 and 4.'
    );
    expect(formatCellAriaLabel(15, 3, false, 0, true)).toBe(
      'Row 2, column 7, 3, editable, conflict.'
    );
    expect(formatConflictMessage([{ kind: 'row', index: 1 }], 3)).toBe('Two 3s in row 2.');
    expect(formatConflictMessage([{ kind: 'box', index: 0 }], null)).toContain('box 1');
    expect(formatConflictMessage([], null)).toBe(COPY.fullWithErrors);
    expect(COPY.localOnlyNotice).toContain('this device only');
  });

  it('formats all hint kinds, difficulties, and unit names', () => {
    expect(formatHintStage({ kind: 'conflict', cells: [0, 1], units: [{ kind: 'column', index: 2 }] }, 0).action).toBe('none');
    expect(formatHintStage({ kind: 'mistake', cell: 5 }, 0).action).toBe('clear_it');
    expect(formatHintStage({ kind: 'unavailable', reason: 'stalled' }, 0).action).toBe('none');

    const lockedProof: HintResult = {
      kind: 'proof',
      steps: [
        {
          kind: 'remove',
          rule: 'pointing',
          evidence: [0, 1],
          units: [
            { kind: 'box', index: 0 },
            { kind: 'row', index: 0 }
          ],
          removals: [{ cell: 5, digit: 6 }]
        },
        {
          kind: 'place',
          rule: 'hidden',
          evidence: [10],
          units: [{ kind: 'column', index: 1 }],
          move: { cell: 10, digit: 4 }
        }
      ]
    };
    expect(formatHintStage(lockedProof, 0).action).toBe('explain');
    expect(formatHintStage(lockedProof, 1).text).toContain('box 1');
    expect(formatHintStage(lockedProof, 2).text).toContain('column 2');
    expect(formatCellAriaLabel(0, 0, false, 0, false)).toBe('Row 1, column 1, empty.');
    expect(formatCellAriaLabel(0, 0, false, digitBit(5), false)).toBe('Row 1, column 1, empty, notes 5.');
    expect(difficultyLabel('easy')).toBe('Easy');
    expect(difficultyLabel('medium')).toBe('Medium');
    expect(difficultyLabel('hard')).toBe('Hard');
    expect(levelTitle('medium', 12)).toBe('Medium 12');

    const nakedProof: HintResult = {
      kind: 'proof',
      steps: [
        { kind: 'place', rule: 'naked', evidence: [12], units: [{ kind: 'row', index: 1 }], move: { cell: 12, digit: 5 } }
      ]
    };
    expect(formatHintStage(nakedProof, 0).text).toContain('row 2, column 4');
    expect(formatHintStage(nakedProof, 1).text).toContain('5');
  });
});
