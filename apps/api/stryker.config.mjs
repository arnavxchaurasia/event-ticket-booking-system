/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: 'npm',
  testRunner: 'vitest',
  vitest: {
    configFile: 'vitest.config.ts',
  },
  coverageAnalysis: 'perTest',
  mutate: [
    'src/domain/**/*.ts',
    'src/application/bookings/bookings.service.ts',
    'src/application/events/events.service.ts',
    '!src/**/*.spec.ts',
    '!src/domain/ports/**',
    '!src/domain/errors/**',
  ],
  reporters: ['clear-text', 'progress'],
  ignoreStatic: true,
};
