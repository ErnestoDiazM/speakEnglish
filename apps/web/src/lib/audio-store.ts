/** Audio propio de un turno, solo para reproducirlo en el cliente ("Oir tu voz"). */
export interface LocalAudio {
  url: string;
  seconds: number;
}

const MAX_RETAINED_AUDIOS = 8;

interface UrlApi {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

/**
 * Custodia los blobs locales: uno "en espera" (transcrito pero aun no enviado) y hasta 8
 * conservados por turno. Revoca la URL de lo que se descarta. Nada se sube ni se guarda.
 */
export class AudioStore {
  private staged: LocalAudio | null = null;
  private retained: LocalAudio[] = [];

  constructor(
    private readonly urls: UrlApi = URL,
    private readonly limit = MAX_RETAINED_AUDIOS,
  ) {}

  /** Deja una grabacion en espera; revoca la que hubiera antes sin enviar. */
  stage(blob: Blob, seconds: number): LocalAudio {
    this.discardStaged();
    this.staged = { url: this.urls.createObjectURL(blob), seconds };
    return this.staged;
  }

  discardStaged(): void {
    if (this.staged) this.urls.revokeObjectURL(this.staged.url);
    this.staged = null;
  }

  /** Pasa el audio en espera a un turno enviado. `evicted` son los turnos que pierden su audio. */
  commit(): { audio: LocalAudio | null; evicted: LocalAudio[] } {
    const audio = this.staged;
    this.staged = null;
    if (!audio) return { audio: null, evicted: [] };
    this.retained.push(audio);
    const evicted = this.retained.splice(0, Math.max(0, this.retained.length - this.limit));
    evicted.forEach((old) => this.urls.revokeObjectURL(old.url));
    return { audio, evicted };
  }

  /** Revoca una URL conservada (p. ej. un turno que se reintenta y se reemplaza). */
  release(audio: LocalAudio): void {
    this.retained = this.retained.filter((a) => a !== audio);
    this.urls.revokeObjectURL(audio.url);
  }

  revokeAll(): void {
    this.discardStaged();
    this.retained.forEach((a) => this.urls.revokeObjectURL(a.url));
    this.retained = [];
  }
}
