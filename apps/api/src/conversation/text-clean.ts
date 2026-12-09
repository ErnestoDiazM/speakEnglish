/** Control characters except newline/tab (\p{Cc}) and invisible format characters (\p{Cf}: bidi, zero width). */
const INVISIBLE_CHARS = /(?![\n\t])\p{Cc}|\p{Cf}/gu;

export function stripInvisibleChars(text: string): string {
  return text.replace(INVISIBLE_CHARS, '');
}

/** class-transformer hook: cleans and trims strings, leaves other values to the validators. */
export function cleanText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? stripInvisibleChars(value).trim() : value;
}
