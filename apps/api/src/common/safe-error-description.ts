const MAX_MESSAGE_CHARS = 200;

/**
 * Log-safe description of an error: name, status/code and the message truncated to 200 chars.
 * Never includes stacks, `meta` or any other property (they may carry user data).
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'non-error exception';
  }
  const { status, code } = error as { status?: unknown; code?: unknown };
  const statusPart = typeof status === 'number' ? ` status=${status}` : '';
  const codePart = typeof code === 'string' ? ` code=${code}` : '';
  return `${error.name}${statusPart}${codePart}: ${error.message.slice(0, MAX_MESSAGE_CHARS)}`;
}
