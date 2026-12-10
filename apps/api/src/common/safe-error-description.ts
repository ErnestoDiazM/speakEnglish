const MAX_MESSAGE_CHARS = 200;

/** Prisma errors (PrismaClientKnownRequestError, ...) can quote query arguments in their message. */
function isPrismaError(error: Error): boolean {
  return error.name.startsWith('PrismaClient');
}

/**
 * Log-safe description of an error: name, status/code and the message truncated to 200 chars.
 * Never includes stacks, `meta` or any other property (they may carry user data). Prisma errors
 * log only name and code: their message can quote the stored values.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'non-error exception';
  }
  const { status, code } = error as { status?: unknown; code?: unknown };
  const statusPart = typeof status === 'number' ? ` status=${status}` : '';
  const codePart = typeof code === 'string' ? ` code=${code}` : '';
  if (isPrismaError(error)) {
    return `${error.name}${codePart}`;
  }
  return `${error.name}${statusPart}${codePart}: ${error.message.slice(0, MAX_MESSAGE_CHARS)}`;
}
