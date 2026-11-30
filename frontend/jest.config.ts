import { createDefaultPreset } from 'ts-jest';

// esModuleInterop: CommonJS packages without a `default` export (i18next) and JSON locale files need it under Jest
const tsJestTransformCfg = createDefaultPreset({ tsconfig: { esModuleInterop: true } }).transform;

/** @type {import("jest").Config} **/
export default {
  preset: 'ts-jest',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts', '<rootDir>/src/i18n/testSetup.ts'],
  testEnvironment: 'jest-environment-jsdom',
  transform: {
    ...tsJestTransformCfg,
  },
  moduleNameMapper: {
    '\\.css$': '<rootDir>/src/__mocks__/styleMock.ts',
  },
  collectCoverage: true,
  coverageReporters: ['json', 'html'],
  coverageThreshold: {
    global: {
      branches: 75,
      functions: 75,
      lines: 75,
      statements: 75,
    },
  },
};
