import type { Request, Response } from 'express';

/**
 * A client's concurrency slot for one transcription request. While the upload is still being
 * received it is tied to the response (`finish`/`close`); once the handler takes over (`handOver`)
 * it is held until `release` is called, even if the client disconnects. `release` is idempotent.
 */
export class TranscribeSlot {
  private released = false;
  private readonly onResponseEnd = (): void => this.release();

  constructor(
    private readonly releaseSlot: () => void,
    private readonly response: Response,
  ) {
    response.once('finish', this.onResponseEnd);
    response.once('close', this.onResponseEnd);
    // The client may already be gone: those events fired before we listened.
    if (response.writableEnded || response.destroyed) {
      this.release();
    }
  }

  get isReleased(): boolean {
    return this.released;
  }

  /** Stops tying the slot to the response: the caller now owns `release`. */
  handOver(): void {
    this.response.off('finish', this.onResponseEnd);
    this.response.off('close', this.onResponseEnd);
  }

  release(): void {
    if (this.released) return;
    this.released = true;
    this.handOver();
    this.releaseSlot();
  }
}

const slots = new WeakMap<Request, TranscribeSlot>();

export function attachSlot(request: Request, slot: TranscribeSlot): void {
  slots.set(request, slot);
}

export function slotOf(request: Request): TranscribeSlot | undefined {
  return slots.get(request);
}
