import { SessionSummaryModelOutputSchema, type SessionSummaryModelOutput } from '@speak/shared';

/** End index (inclusive) of the balanced {...} that starts at `start`, or -1. Aware of JSON strings. */
function balancedEnd(raw: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < raw.length; i += 1) {
    const char = raw.charAt(i);
    if (inString) {
      if (char === '\\') i += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function validate(candidate: string): SessionSummaryModelOutput | null {
  let data: unknown;
  try {
    data = JSON.parse(candidate);
  } catch {
    return null;
  }
  const result = SessionSummaryModelOutputSchema.safeParse(data);
  return result.success ? result.data : null;
}

/**
 * Looks for the first balanced top-level {...} that is valid JSON and passes the zod schema, so
 * stray prose (even with braces of its own), ``` fences and a leaked draft before the answer do
 * not matter. Returns null on any failure or truncation: the caller must not expose the raw text.
 */
export function parseSummaryOutput(raw: string): SessionSummaryModelOutput | null {
  let from = raw.indexOf('{');
  while (from >= 0) {
    const end = balancedEnd(raw, from);
    if (end < 0) return null;
    const output = validate(raw.slice(from, end + 1));
    if (output) return output;
    from = raw.indexOf('{', end + 1);
  }
  return null;
}
