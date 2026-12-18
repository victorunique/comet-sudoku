import { describe, expect, it } from 'vitest';
import { countSolutions } from '../../../src/domain/uniqueness.js';

const E1 =
  '470815629158902003609047108036400590780150030590023784007590042960030800040700000';
const M1 =
  '030000004078019000941320850026804901009260540400100070090008005100000700067540000';
const H1 =
  '704800000028005701500000082000081250000002000090700068073000800401200030000000016';
const H2 =
  '000050000030467520005309007002001080004900300000000005000000854007500910400092000';

describe('domain/uniqueness', () => {
  it('confirms unique solutions for all 4 TDD Appendix A fixtures', () => {
    for (const grid of [E1, M1, H1, H2]) {
      const res = countSolutions(grid);
      expect(res.timedOut).toBe(false);
      expect(res.count).toBe(1);
      expect(res.solution).toHaveLength(81);
    }
  });

  it('returns 0 for unsolvable or conflicting grids', () => {
    const conflicting = '44' + E1.slice(2);
    expect(countSolutions(conflicting).count).toBe(0);

    // Valid givens with no solution: r1c3 forced to 3, but put 3 in col 3? Already 3 in r4c2, put 3 in r2c3
    // Better: empty grid with 1-8 in row 1 and 9 in col 9 -> r1c9 has 0 candidates
    const noCand =
      '123456780' +
      '000000009' +
      '0'.repeat(63);
    expect(countSolutions(noCand).count).toBe(0);
  });

  it('returns 2 (multi-solution) when a puzzle has more than one solution', () => {
    const multi = '0'.repeat(81);
    const res = countSolutions(multi);
    expect(res.count).toBe(2);
    expect(res.timedOut).toBe(false);
  });

  it('flags timedOut when node budget is exceeded', () => {
    const res = countSolutions(H2, 2);
    expect(res.timedOut).toBe(true);
  });
});
