import { CorrectionsSchema, MAX_CORRECTION_CHANGES, type Corrections } from '@speak/shared';
import { CORRECTIONS_DELIMITER } from './conversation.constants';

export interface ParsedTutorResponse {
  /** Last piece of tutor text still held back (may be empty). */
  text: string;
  corrections: Corrections | null;
}

/**
 * Incremental parser for "tutor reply <<<CORRECTIONS>>> JSON".
 * `push` returns the tutor text that is safe to stream now. It holds back trailing whitespace and
 * any suffix that could be the start of the delimiter, because the delimiter may be split across
 * chunks. `finish` flushes the rest and validates the JSON; invalid corrections yield null.
 */
export class TutorResponseParser {
  private pending = '';
  private json = '';
  private started = false;
  private delimiterSeen = false;

  push(chunk: string): string {
    if (this.delimiterSeen) {
      this.json += chunk;
      return '';
    }
    this.pending += chunk;
    if (!this.started) {
      this.pending = this.pending.trimStart();
      if (this.pending === '') return '';
      this.started = true;
    }
    const at = this.pending.indexOf(CORRECTIONS_DELIMITER);
    if (at >= 0) {
      this.delimiterSeen = true;
      this.json = this.pending.slice(at + CORRECTIONS_DELIMITER.length);
      const text = this.pending.slice(0, at).trimEnd();
      this.pending = '';
      return text;
    }
    return this.releaseSafePrefix();
  }

  finish(): ParsedTutorResponse {
    if (!this.delimiterSeen) {
      const text = this.pending.trimEnd();
      this.pending = '';
      return { text, corrections: null };
    }
    return { text: '', corrections: parseCorrections(this.json) };
  }

  private releaseSafePrefix(): string {
    const held = ambiguousSuffixLength(this.pending);
    const candidate = this.pending.slice(0, this.pending.length - held);
    const safe = candidate.trimEnd();
    this.pending = this.pending.slice(safe.length);
    return safe;
  }
}

/** Length of the longest suffix of `text` that is a proper prefix of the delimiter. */
function ambiguousSuffixLength(text: string): number {
  const max = Math.min(text.length, CORRECTIONS_DELIMITER.length - 1);
  for (let len = max; len > 0; len--) {
    if (CORRECTIONS_DELIMITER.startsWith(text.slice(text.length - len))) return len;
  }
  return 0;
}

/**
 * Tolerates ``` fences and stray prose by taking the outermost {...}. More than
 * MAX_CORRECTION_CHANGES changes are trimmed (the most important come first) instead of
 * discarding the whole result; any other schema violation yields null.
 */
function parseCorrections(raw: string): Corrections | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const result = CorrectionsSchema.safeParse(trimChanges(data));
  return result.success ? result.data : null;
}

function trimChanges(data: unknown): unknown {
  if (
    typeof data === 'object' &&
    data !== null &&
    'changes' in data &&
    Array.isArray(data.changes)
  ) {
    return { ...data, changes: data.changes.slice(0, MAX_CORRECTION_CHANGES) };
  }
  return data;
}
