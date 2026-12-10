import type { Level, RecurringError, SessionSummary, SummarySource } from '@speak/shared';

export class RecurringErrorDto implements RecurringError {
  pattern!: string;
  explanation!: string;
  examples!: { from: string; to: string }[];

  static fromRecurringError({ pattern, explanation, examples }: RecurringError): RecurringErrorDto {
    const dto = new RecurringErrorDto();
    dto.pattern = pattern;
    dto.explanation = explanation;
    dto.examples = examples.map(({ from, to }) => ({ from, to }));
    return dto;
  }
}

export class SessionSummaryResponseDto implements SessionSummary {
  source!: SummarySource;
  turns!: number;
  adjustedTurns!: number;
  achievements!: string[];
  recurringErrors!: RecurringErrorDto[];
  practicePhrases!: string[];
  suggestedLevel!: Level | null;

  static fromSummary(summary: SessionSummary): SessionSummaryResponseDto {
    const dto = new SessionSummaryResponseDto();
    dto.source = summary.source;
    dto.turns = summary.turns;
    dto.adjustedTurns = summary.adjustedTurns;
    dto.achievements = [...summary.achievements];
    dto.recurringErrors = summary.recurringErrors.map(RecurringErrorDto.fromRecurringError);
    dto.practicePhrases = [...summary.practicePhrases];
    dto.suggestedLevel = summary.suggestedLevel;
    return dto;
  }
}
