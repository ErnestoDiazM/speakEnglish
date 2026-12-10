import type { Corrections } from '@speak/shared';
import type { UiError } from './api/errors';
import type { LocalAudio } from './audio-store';

/** De donde salio el texto del alumno. */
export type InputSource = 'typed' | 'transcribed' | 'dictated';

/**
 * waiting: enviado, aun sin token. streaming: llegando la respuesta. complete: terminado.
 * failed: no hubo respuesta ("No se envio"). cut: respuesta parcial cortada por un error.
 */
type ExchangeStatus = 'waiting' | 'streaming' | 'complete' | 'failed' | 'cut';

/** Un turno del alumno y la respuesta del tutor, vivos solo en memoria. */
export interface Exchange {
  id: string;
  userText: string;
  source: InputSource;
  audio: LocalAudio | null;
  tutorText: string;
  /** undefined: aun no llego; null: el modelo no dio correcciones utilizables. */
  corrections: Corrections | null | undefined;
  status: ExchangeStatus;
  error: UiError | null;
  startedAt: number;
}

export const isPending = (exchange: Exchange): boolean =>
  exchange.status === 'waiting' || exchange.status === 'streaming';
