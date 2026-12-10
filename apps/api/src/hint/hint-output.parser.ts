import { HintModelOutputSchema } from '@speak/shared';
import type { Hint } from './hint.types';

/**
 * Takes the outermost {...} (tolerates ``` fences and stray prose) and validates it with zod.
 * Returns null on any failure: the caller must not expose the raw model text.
 */
export function parseHintOutput(raw: string): Hint | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const result = HintModelOutputSchema.safeParse(data);
  if (!result.success) return null;
  const { suggestion, note } = result.data;
  return note ? { suggestion, note } : { suggestion };
}
