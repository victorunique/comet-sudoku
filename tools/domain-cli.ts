import { inspectBoard } from '../src/domain/board.js';
import { planHint, solveWithTechniques } from '../src/domain/hints.js';
import { countSolutions } from '../src/domain/uniqueness.js';
import type { Difficulty } from '../src/domain/types.js';

function printHelp(): void {
  console.log(`Comet Sudoku Domain CLI
Usage:
  npx tsx tools/domain-cli.ts inspect <81-char-givens> [81-char-entries]
  npx tsx tools/domain-cli.ts solve <81-char-givens>
  npx tsx tools/domain-cli.ts grade <81-char-givens>
  npx tsx tools/domain-cli.ts hint <easy|medium|hard> <81-char-givens> [81-char-entries]`);
}

function handleGrade(givens: string): void {
  const uniq = countSolutions(givens);
  if (uniq.count !== 1) {
    console.log(JSON.stringify({ unique: false, count: uniq.count, timedOut: uniq.timedOut }));
    return;
  }
  const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
  for (const diff of diffs) {
    const res = solveWithTechniques(givens, diff);
    if (res.solved) {
      console.log(JSON.stringify({ unique: true, difficulty: diff, rules: Array.from(res.usedRules), stepCount: res.steps.length }));
      return;
    }
  }
  console.log(JSON.stringify({ unique: true, difficulty: 'ungraded' }));
}

function handleHint(diff: string, givens: string, entries: string): boolean {
  if (diff !== 'easy' && diff !== 'medium' && diff !== 'hard') return false;
  const uniq = countSolutions(givens);
  if (!uniq.solution) throw new Error('Grid has no solution');
  console.log(JSON.stringify(planHint(givens, entries, { difficulty: diff, solution: uniq.solution }, null)));
  return true;
}

function dispatch(args: string[]): boolean {
  const [cmd, a1, a2, a3] = args;
  if (!a1) return false;
  switch (cmd) {
    case 'inspect':
      console.log(JSON.stringify(inspectBoard(a1, a2 ?? '0'.repeat(81))));
      return true;
    case 'solve':
      console.log(JSON.stringify(countSolutions(a1)));
      return true;
    case 'grade':
      handleGrade(a1);
      return true;
    case 'hint':
      return a2 !== undefined && handleHint(a1, a2, a3 ?? '0'.repeat(81));
    default:
      return false;
  }
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printHelp();
    return;
  }
  if (!dispatch(args)) {
    printHelp();
    process.exitCode = 1;
  }
}

main();
