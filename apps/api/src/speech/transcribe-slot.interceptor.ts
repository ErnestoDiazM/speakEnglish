import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { EMPTY, finalize, type Observable } from 'rxjs';
import { slotOf } from './transcribe-slot';

/**
 * Runs after the upload was received. From here the client's slot is no longer tied to the
 * response: it is released only when the handler's work ends (success, error or pipe failure), so
 * a client that disconnects mid-call cannot start a second transcription while the provider call
 * is still running. If the response already ended (client gone, slot already freed) the handler is
 * skipped.
 */
@Injectable()
export class TranscribeSlotInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const slot = slotOf(context.switchToHttp().getRequest<Request>());
    if (!slot) {
      return next.handle();
    }
    if (slot.isReleased) {
      return EMPTY;
    }
    slot.handOver();
    return next.handle().pipe(finalize(() => slot.release()));
  }
}
