/** Unit tests synth the stack locally and need no AWS account.
 * test/tap-stack.int.test.ts is excluded: it calls a deployed stack
 * (and currently has TypeScript errors / a missing axios dependency),
 * so it cannot run in CI or locally without a deploy. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.unit.test.ts'],
};
