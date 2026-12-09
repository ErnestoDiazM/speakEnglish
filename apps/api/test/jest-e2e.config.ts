import type { Config } from 'jest';

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '..',
  roots: ['<rootDir>/test'],
  testRegex: '.*\\.(e2e|int)-spec\\.ts$',
  // Prisma's generated client imports siblings with a .js suffix.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': 'ts-jest' },
  setupFiles: ['<rootDir>/test/setup-network.ts', '<rootDir>/test/setup-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/teardown-network.ts'],
  testEnvironment: 'node',
};

export default config;
