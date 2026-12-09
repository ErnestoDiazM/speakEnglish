import { z } from 'zod';

export const MAX_CORRECTION_CHANGES = 5;
const MAX_TEXT_CHARS = 500;
const MAX_EXPLANATION_CHARS = 200;

export const CorrectionChangeSchema = z.object({
  from: z.string().max(MAX_TEXT_CHARS),
  to: z.string().max(MAX_TEXT_CHARS),
  /** One short sentence in simple Spanish. */
  explanation: z.string().min(1).max(MAX_EXPLANATION_CHARS),
});

export const CorrectionsSchema = z.object({
  original: z.string().max(MAX_TEXT_CHARS),
  corrected: z.string().max(MAX_TEXT_CHARS),
  changes: z.array(CorrectionChangeSchema).max(MAX_CORRECTION_CHANGES),
  isCorrect: z.boolean(),
});

export type CorrectionChange = z.infer<typeof CorrectionChangeSchema>;
export type Corrections = z.infer<typeof CorrectionsSchema>;
