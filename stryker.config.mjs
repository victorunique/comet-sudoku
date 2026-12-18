/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: 'npm',
  testRunner: 'vitest',
  vitest: {
    configFile: 'vitest.config.ts'
  },
  mutate: [
    'src/domain/**/*.ts',
    'src/application/**/*.ts',
    '!src/domain/types.ts',
    '!src/application/commands.ts'
  ],
  reporters: ['clear-text', 'progress', 'json'],
  thresholds: {
    high: 90,
    low: 85,
    break: 85
  },
  concurrency: 4
};
