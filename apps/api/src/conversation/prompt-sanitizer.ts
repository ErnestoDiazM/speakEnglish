import { stripInvisibleChars } from './text-clean';

/** Delimiter and fence tags, matched tolerantly (case, inner spaces, attributes) so variants cannot slip through. */
const FAKE_FENCES: readonly RegExp[] = [
  /<<<\s*CORRECTIONS\s*>>>/gi,
  /<\s*\/?\s*learner_message\b[^>]*>/gi,
  /<\s*\/?\s*tutor_prev\b[^>]*>/gi,
  /<\s*\/?\s*learner_request\b[^>]*>/gi,
];

/** Removes fakes until none is left, so nesting ("<<<CORRECTIONS<<<CORRECTIONS>>>>>>") cannot rebuild one. */
function removeFakeFences(text: string): string {
  let current = text;
  for (;;) {
    const next = FAKE_FENCES.reduce((acc, pattern) => acc.replace(pattern, ''), current);
    if (next === current) return current;
    current = next;
  }
}

/**
 * NFKC folds full-width homoglyphs (＜＜＜) into ASCII before matching; then fakes are removed,
 * the text trimmed and capped.
 */
export function sanitizeClientText(text: string, maxChars: number): string {
  return removeFakeFences(stripInvisibleChars(text.normalize('NFKC')))
    .trim()
    .slice(0, maxChars);
}

export function fenceText(text: string, open: string, close: string): string {
  return `${open}
${text}
${close}`;
}
