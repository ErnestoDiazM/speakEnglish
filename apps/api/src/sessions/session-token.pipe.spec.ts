import { BadRequestException } from '@nestjs/common';
import { SessionTokenPipe } from './session-token.pipe';

describe('SessionTokenPipe', () => {
  const pipe = new SessionTokenPipe();

  it('accepts a base64url token', () => {
    const token = 'A'.repeat(43);

    expect(pipe.transform(token)).toBe(token);
  });

  it.each([
    ['a missing header', undefined],
    ['an empty header', ''],
    ['a header repeated as an array', ['a', 'b']],
    ['a token over 128 characters', 'a'.repeat(129)],
    ['characters outside base64url', 'abc.def'],
    ['spaces', 'abc def'],
  ])('answers 400 for %s', (_name, value) => {
    expect(() => pipe.transform(value)).toThrow(BadRequestException);
  });
});
