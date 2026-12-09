import { shouldVerifyFreeModels } from './free-model-policy';

describe('shouldVerifyFreeModels', () => {
  it.each([
    { isProduction: true, verifyRequested: true, expected: true },
    { isProduction: true, verifyRequested: false, expected: true },
    { isProduction: false, verifyRequested: true, expected: true },
    { isProduction: false, verifyRequested: false, expected: false },
  ])(
    'production=$isProduction, requested=$verifyRequested -> $expected',
    ({ isProduction, verifyRequested, expected }) => {
      expect(shouldVerifyFreeModels(isProduction, verifyRequested)).toBe(expected);
    },
  );
});
