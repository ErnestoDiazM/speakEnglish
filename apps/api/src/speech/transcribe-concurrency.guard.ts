import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { normalizeClientIp } from '../common/client-tracker';
import { attachSlot, TranscribeSlot } from './transcribe-slot';
import { TranscribeConcurrencyService } from './transcribe-concurrency.service';

/**
 * Takes the client's concurrency slot BEFORE the upload is buffered. Until the handler starts the
 * slot is freed when the response ends (upload rejected, client gone); TranscribeSlotInterceptor
 * then takes over so it lasts as long as the transcription itself.
 */
@Injectable()
export class TranscribeConcurrencyGuard implements CanActivate {
  constructor(private readonly concurrency: TranscribeConcurrencyService) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const release = this.concurrency.acquire(normalizeClientIp(request.ip));
    attachSlot(request, new TranscribeSlot(release, response));
    return true;
  }
}
