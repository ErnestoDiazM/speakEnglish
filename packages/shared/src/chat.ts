import type { Corrections } from './corrections';

export type ChatRole = 'user' | 'tutor';

export interface ChatTurn {
  role: ChatRole;
  text: string;
}

/** Events of one tutor turn, in the order they are streamed. */
export type TutorStreamEvent =
  | { type: 'delta'; text: string }
  /** `null` when the model gave no usable corrections (never an error). */
  | { type: 'corrections'; corrections: Corrections | null }
  | { type: 'done' }
  | { type: 'error'; code: string; message: string };
