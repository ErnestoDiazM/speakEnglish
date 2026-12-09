import { Logger } from '@nestjs/common';
import type { TutorStreamEvent } from '@speak/shared';
import type { Response } from 'express';
import { describeError } from '../../common/safe-error-description';
import { serializeSseEvent, toStreamErrorEvent } from './tutor-sse.serializer';

const logger = new Logger('TutorSse');

type TutorStream = AsyncGenerator<TutorStreamEvent, void, void>;

function openStream(response: Response): void {
  response.status(200);
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  // no-transform stops proxies from compressing/re-chunking the stream.
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('X-Accel-Buffering', 'no'); // tell nginx/Traefik-style proxies not to buffer
  response.flushHeaders();
}

/**
 * Pulls the FIRST event before touching the response, so a failure there (quota exhausted,
 * bad request...) rejects and the global filter answers with a regular HTTP error. Only then
 * the SSE stream is opened; later failures become an `error` event. The close listener is
 * registered before the first pull: a client disconnect, even before the first event, stops the
 * generator so the LLM router can settle the quota.
 */
export async function writeTutorStream(stream: TutorStream, response: Response): Promise<void> {
  let clientGone = false;
  const stop = (): void => {
    clientGone = true;
    stream.return().catch(() => undefined); // queued until a pending next() settles
  };
  response.on('close', () => {
    if (!response.writableEnded) stop();
  });
  if (response.destroyed) {
    stop();
    return;
  }

  let step = await stream.next();
  if (clientGone) {
    return;
  }

  openStream(response);
  try {
    while (!step.done && !clientGone) {
      response.write(serializeSseEvent(step.value));
      step = await stream.next();
    }
  } catch (error) {
    logger.error(`stream failed after first event: ${describeError(error)}`);
    if (!clientGone) response.write(serializeSseEvent(toStreamErrorEvent(error)));
  } finally {
    response.end();
  }
}
