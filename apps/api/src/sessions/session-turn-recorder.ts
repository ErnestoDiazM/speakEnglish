import { Injectable, Logger } from '@nestjs/common';
import type { TutorStreamEvent } from '@speak/shared';
import { SessionRepository } from './session.repository';

type TutorEvents = AsyncGenerator<TutorStreamEvent, void, void>;

/**
 * Wraps the event stream of a tutor turn and stores the turn when `corrections` arrives, before
 * that event goes on to the client. ConversationService stays unaware of sessions. A stream that
 * ends early (client left, error before `corrections`) stores nothing. Saving is best effort: a
 * database failure is logged (without data) and the stream goes on.
 */
@Injectable()
export class SessionTurnRecorder {
  private readonly logger = new Logger(SessionTurnRecorder.name);

  constructor(private readonly repository: SessionRepository) {}

  /**
   * `for await` closes `events` when this generator is closed early, so the router still settles
   * its quota.
   */
  async *record(sessionId: string, userText: string, events: TutorEvents): TutorEvents {
    for await (const event of events) {
      if (event.type === 'corrections') {
        await this.save(sessionId, userText, event.corrections);
      }
      yield event;
    }
  }

  private async save(
    sessionId: string,
    userText: string,
    corrections: Extract<TutorStreamEvent, { type: 'corrections' }>['corrections'],
  ): Promise<void> {
    try {
      const result = await this.repository.appendTurn(sessionId, { userText, corrections });
      if (result !== 'saved') {
        this.logger.warn(`turn not stored: session ${result}`);
      }
    } catch (error) {
      // Only the error class: Prisma messages can quote the stored values.
      this.logger.warn(
        `could not store a turn error=${error instanceof Error ? error.name : 'unknown'}`,
      );
    }
  }
}
