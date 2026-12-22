import { z } from 'zod';

export const analyzeRequestSchema = z.object({
  requestText: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'requestText is required.'
          : 'requestText must be a string.',
    })
    .trim()
    .min(5, 'requestText must be at least 5 characters long.')
    .max(5000, 'requestText must be at most 5000 characters long.'),
});

export const confirmedItemSchema = z.object({
  item: z.string().min(1),
  evidence: z.string().min(1),
  reason: z.string().min(1),
});

export const unclearItemSchema = z.object({
  term: z.string().min(1),
  evidence: z.string().min(1),
  reason: z.string().min(1),
});

export const missingItemSchema = z.object({
  category: z.string().min(1),
  reason: z.string().min(1),
});

export const briefSchema = z.object({
  overview: z.string().min(1),
  confirmedDeliverables: z.array(z.string().min(1)),
  unresolvedNote: z.string().min(1),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1),
  task: z.string().min(1),
  status: z.enum(['confirmed', 'needs_clarification']),
});

export const clientQuestionSchema = z.object({
  priority: z.number().int().min(1),
  question: z.string().min(1),
  category: z.string().min(1),
});

export const analysisResponseSchema = z.object({
  confirmed: z.array(confirmedItemSchema),
  unclear: z.array(unclearItemSchema),
  missing: z.array(missingItemSchema),
  brief: briefSchema,
  checklist: z.array(checklistItemSchema),
  clientQuestions: z.array(clientQuestionSchema).max(6),
});
