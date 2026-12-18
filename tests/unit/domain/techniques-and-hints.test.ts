import { describe, expect, it } from 'vitest';
import { planHint, solveWithTechniques } from '../../../src/domain/hints.js';
import { verifyProofSteps } from '../../../src/domain/proof-verifier.js';
import { countSolutions } from '../../../src/domain/uniqueness.js';
import { mergeBoard } from '../../../src/domain/board.js';
import type { Difficulty, ProofStep } from '../../../src/domain/types.js';

const E1 =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const M1 =
  '030000004078019000941320850026804901009260540400100070090008005100000700067540000';
const H1 =
  '704800000028005701500000082000081250000002000090700068073000800401200030000000016';
const H2 =
  '000050000030467520005309007002001080004900300000000005000000854007500910400092000';
const H1_INTERMEDIATE =
  '714820090028005741500000082007081250000002070090700068073000820401200037000000016';

function seededShuffle(arr: number[], seed: number): number[] {
  const copy = [...arr];
  let s = (seed + 1) * 1664525;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i] ?? 0;
    copy[i] = copy[j] ?? 0;
    copy[j] = tmp;
  }
  return copy;
}

describe('domain/techniques and hints', () => {
  it('grades E1 as easy, M1 as medium, H1 & H2 as hard', () => {
    expect(solveWithTechniques(E1, 'easy').solved).toBe(true);

    expect(solveWithTechniques(M1, 'easy').solved).toBe(false);
    const m1 = solveWithTechniques(M1, 'medium');
    expect(m1.solved).toBe(true);
    expect(m1.usedRules.has('hidden')).toBe(true);

    expect(solveWithTechniques(H1, 'medium').solved).toBe(false);
    const h1 = solveWithTechniques(H1, 'hard');
    expect(h1.solved).toBe(true);
    expect(h1.usedRules.has('pair')).toBe(true);

    expect(solveWithTechniques(H2, 'medium').solved).toBe(false);
    const h2 = solveWithTechniques(H2, 'hard');
    expect(h2.solved).toBe(true);
    expect(h2.usedRules.has('pointing') || h2.usedRules.has('claiming')).toBe(true);
  });

  it('produces the exact Naked Pair -> Naked Single proof on H1 intermediate board', () => {
    const h1Sol = countSolutions(H1).solution ?? '';
    const entries = Array.from({ length: 81 }, (_, i) =>
      H1[i] === '0' ? (H1_INTERMEDIATE[i] ?? '0') : '0'
    ).join('');
    const result = planHint(H1, entries, { difficulty: 'hard', solution: h1Sol }, 20);
    expect(result.kind).toBe('proof');
    if (result.kind === 'proof') {
      const pairStep = result.steps.find((s) => s.kind === 'remove' && s.rule === 'pair');
      expect(pairStep).toBeDefined();
      if (pairStep && pairStep.kind === 'remove') {
        expect(pairStep.evidence).toEqual([19, 24]);
        expect(pairStep.removals).toContainEqual({ cell: 20, digit: 6 });
      }
      const lastStep = result.steps[result.steps.length - 1];
      expect(lastStep?.kind).toBe('place');
      if (lastStep && lastStep.kind === 'place') {
        expect(lastStep.move).toEqual({ cell: 20, digit: 9 });
      }
      expect(verifyProofSteps(mergeBoard(H1, entries), result.steps).valid).toBe(true);
    }
  });

  it('prioritizes conflict, then non-duplicate mistake (preferring selected), then Full House', () => {
    const e1Sol = countSolutions(E1).solution ?? '';
    const level = { difficulty: 'easy' as const, solution: e1Sol };

    const conflictEntries = Array.from({ length: 81 }, () => '0');
    conflictEntries[15] = '3';
    expect(planHint(E1, conflictEntries.join(''), level, 2).kind).toBe('conflict');

    const mistakeEntries = Array.from({ length: 81 }, () => '0');
    mistakeEntries[79] = '5';
    mistakeEntries[80] = '1';
    expect(planHint(E1, mistakeEntries.join(''), level, 80)).toEqual({ kind: 'mistake', cell: 80 });
    expect(planHint(E1, mistakeEntries.join(''), level, 2)).toEqual({ kind: 'mistake', cell: 79 });

    const rProof = planHint(E1, '0'.repeat(81), level, 2);
    expect(rProof.kind).toBe('proof');
    if (rProof.kind === 'proof') {
      const step = rProof.steps[0];
      expect(step?.kind).toBe('place');
      if (step && step.kind === 'place') {
        expect(step.rule).toBe('full');
        expect(step.move).toEqual({ cell: 2, digit: 3 });
      }
    }
  });

  it('prefers steps involving the selected cell or its shared unit', () => {
    const e1Sol = countSolutions(E1).solution ?? '';
    // On E1 with cells 2, 19, 55 filled, there are no Full Houses and multiple Naked Singles (including 13 and 21)
    const entries = Array.from({ length: 81 }, () => '0');
    entries[2] = '3';
    entries[19] = '2';
    entries[55] = '1';
    const rA = planHint(E1, entries.join(''), { difficulty: 'easy', solution: e1Sol }, 13);
    const rB = planHint(E1, entries.join(''), { difficulty: 'easy', solution: e1Sol }, 21);
    expect(rA.kind).toBe('proof');
    expect(rB.kind).toBe('proof');
    if (rA.kind === 'proof' && rB.kind === 'proof') {
      const lastA = rA.steps[rA.steps.length - 1];
      const lastB = rB.steps[rB.steps.length - 1];
      expect(lastA?.kind === 'place' && lastA.move.cell).toBe(13);
      expect(lastB?.kind === 'place' && lastB.move.cell).toBe(21);
    }
  });

  it('returns unavailable when difficulty cap stalls', () => {
    const m1Sol = countSolutions(M1).solution ?? '';
    // Create a board from M1 where all easy steps are already filled -> stalls under easy cap
    const easyPartial = solveWithTechniques(M1, 'easy');
    const entries = Array.from({ length: 81 }, () => '0');
    for (const s of easyPartial.steps) {
      if (s.kind === 'place') entries[s.move.cell] = String(s.move.digit);
    }
    const res = planHint(M1, entries.join(''), { difficulty: 'easy', solution: m1Sol }, null);
    expect(res).toEqual({ kind: 'unavailable', reason: 'stalled' });
  });

  it('rejects malformed proof steps in independent proof verifier', () => {
    const values = mergeBoard(E1, '0'.repeat(81));
    expect(verifyProofSteps(values, []).valid).toBe(false);

    // Wrong digit on occupied cell
    const badOccupied: ProofStep = {
      kind: 'place',
      rule: 'naked',
      evidence: [0],
      units: [{ kind: 'row', index: 0 }],
      move: { cell: 0, digit: 4 }
    };
    expect(verifyProofSteps(values, [badOccupied]).valid).toBe(false);

    // Claiming full house on non-full unit
    const badFull: ProofStep = {
      kind: 'place',
      rule: 'full',
      evidence: [],
      units: [{ kind: 'row', index: 1 }],
      move: { cell: 13, digit: 6 }
    };
    expect(verifyProofSteps(values, [badFull]).valid).toBe(false);

    // Place step not last
    const validPlace: ProofStep = {
      kind: 'place',
      rule: 'full',
      evidence: [0, 1, 3, 4, 5, 6, 7, 8],
      units: [{ kind: 'row', index: 0 }],
      move: { cell: 2, digit: 3 }
    };
    expect(verifyProofSteps(values, [validPlace, validPlace]).valid).toBe(false);

    // Invalid pair removal (evidence not a pair)
    const badPair: ProofStep = {
      kind: 'remove',
      rule: 'pair',
      evidence: [2, 13],
      units: [{ kind: 'row', index: 0 }],
      removals: [{ cell: 15, digit: 3 }]
    };
    expect(verifyProofSteps(values, [badPair, validPlace]).valid).toBe(false);

    // Invalid locked removal (missing target unit)
    const badLocked: ProofStep = {
      kind: 'remove',
      rule: 'pointing',
      evidence: [2],
      units: [{ kind: 'box', index: 0 }],
      removals: [{ cell: 15, digit: 3 }]
    };
    expect(verifyProofSteps(values, [badLocked, validPlace]).valid).toBe(false);

    // Proof ending with remove step (no placement)
    const h1Values = mergeBoard(H1, Array.from({ length: 81 }, (_, i) => (H1[i] === '0' ? (H1_INTERMEDIATE[i] ?? '0') : '0')).join(''));
    const pairOnly: ProofStep = {
      kind: 'remove',
      rule: 'pair',
      evidence: [19, 24],
      units: [{ kind: 'row', index: 2 }],
      removals: [{ cell: 20, digit: 6 }]
    };
    expect(verifyProofSteps(h1Values, [pairOnly]).valid).toBe(false);

    // Pair removal targeting an evidence cell itself
    const badPairTarget: ProofStep = {
      kind: 'remove',
      rule: 'pair',
      evidence: [19, 24],
      units: [{ kind: 'row', index: 2 }],
      removals: [{ cell: 19, digit: 6 }]
    };
    expect(verifyProofSteps(h1Values, [badPairTarget, validPlace]).valid).toBe(false);

    // Pair removal with digit not in pair mask
    const badPairDigit: ProofStep = {
      kind: 'remove',
      rule: 'pair',
      evidence: [19, 24],
      units: [{ kind: 'row', index: 2 }],
      removals: [{ cell: 20, digit: 9 }]
    };
    expect(verifyProofSteps(h1Values, [badPairDigit, validPlace]).valid).toBe(false);

    // Invalid hidden single (multiple cells in row 9 can take 2)
    const badHidden: ProofStep = {
      kind: 'place',
      rule: 'hidden',
      evidence: [72],
      units: [{ kind: 'row', index: 8 }],
      move: { cell: 72, digit: 2 }
    };
    expect(verifyProofSteps(values, [badHidden]).valid).toBe(false);
  });

  it('passes 10-seed random-order trajectory verification on all 4 Appendix A fixtures', () => {
    const cases: Array<{ name: string; givens: string; difficulty: Difficulty }> = [
      { name: 'E1', givens: E1, difficulty: 'easy' },
      { name: 'M1', givens: M1, difficulty: 'medium' },
      { name: 'H1', givens: H1, difficulty: 'hard' },
      { name: 'H2', givens: H2, difficulty: 'hard' }
    ];

    for (const c of cases) {
      const solution = countSolutions(c.givens).solution ?? '';
      const emptyIndices: number[] = [];
      for (let i = 0; i < 81; i++) {
        if (c.givens[i] === '0') emptyIndices.push(i);
      }

      for (let seed = 0; seed < 10; seed++) {
        const order = seededShuffle(emptyIndices, seed);
        const entries = Array.from({ length: 81 }, () => '0');
        for (const idx of order) {
          const hint = planHint(c.givens, entries.join(''), { difficulty: c.difficulty, solution }, null);
          expect(hint.kind, `${c.name} seed=${seed}`).toBe('proof');
          if (hint.kind === 'proof') {
            const values = mergeBoard(c.givens, entries.join(''));
            expect(verifyProofSteps(values, hint.steps).valid, `${c.name} seed=${seed}`).toBe(true);
            const last = hint.steps[hint.steps.length - 1];
            expect(last?.kind).toBe('place');
            if (last && last.kind === 'place') {
              expect(last.move.digit).toBe(Number(solution[last.move.cell]));
            }
          }
          entries[idx] = solution[idx] ?? '0';
        }
      }
    }
  });
});
