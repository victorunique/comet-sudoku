/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: 'npm',
  testRunner: 'vitest',
  vitest: {
    configFile: 'vitest.mutation.config.ts'
  },
  mutate: [
    'src/domain/board.ts',
    'src/domain/units.ts',
    'src/domain/progress.ts',
    'src/application/router.ts',
    'src/ui/layout.ts'
  ],
  reporters: ['clear-text', 'progress', 'json'],
  thresholds: {
    high: 90,
    low: 85,
    break: 85
  },
  concurrency: 6
};
