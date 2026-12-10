import { describeError } from './safe-error-description';

describe('describeError', () => {
  it('includes name, status, code and the message', () => {
    const error = Object.assign(new Error('nope'), { status: 413, code: 'X1' });
    expect(describeError(error)).toBe('Error status=413 code=X1: nope');
  });

  it('truncates the message to 200 characters', () => {
    const text = describeError(new Error('a'.repeat(500)));
    expect(text).toBe(`Error: ${'a'.repeat(200)}`);
  });

  it('never leaks other properties or the stack', () => {
    const error = Object.assign(new Error('x'), { meta: { secret: 'user text' } });
    expect(describeError(error)).not.toContain('user text');
    expect(describeError(error)).not.toContain('at ');
  });

  it('logs only name and code for Prisma errors, whose message can quote user data', () => {
    class PrismaClientKnownRequestError extends Error {
      readonly code = 'P2002';
      constructor() {
        super('Invalid invocation: userText: "my private sentence"');
        this.name = 'PrismaClientKnownRequestError';
      }
    }

    expect(describeError(new PrismaClientKnownRequestError())).toBe(
      'PrismaClientKnownRequestError code=P2002',
    );
  });

  it('handles non-errors', () => {
    expect(describeError('boom')).toBe('non-error exception');
  });
});
