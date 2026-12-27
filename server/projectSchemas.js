import { z } from 'zod';
import {
  analyzeRequestSchema,
  confirmedItemSchema,
  unclearItemSchema,
  missingItemSchema,
  clientQuestionSchema,
} from './schema.js';

export const uuidSchema = z.string().uuid({ message: 'Invalid project identifier.' });

export const sourceLanguageSchema = z.enum(['auto', 'en', 'hi', 'gu']).default('en');
export const outputLanguageSchema = z.enum(['en', 'hi', 'gu']).default('en');
export const projectStatusSchema = z.enum(['draft', 'in_review', 'confirmed', 'archived']);

export const versionNumberSchema = z.coerce
  .number()
  .int()
  .min(1, { message: 'Version number must be a positive integer.' })
  .max(100000);

export const listProjectsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});

/**
 * Normalizes a client-submitted analysis payload back into raw candidate items
 * so the server can deterministically re-run `resolveAnalysisEvidence(requestText, ...)`.
 * Any client-supplied `verified` / `evidenceSpan` / `provenanceStatus` claims are ignored.
 */
const incomingDeliverableSchema = z.union([
  z.string().min(1),
  z.object({
    text: z.string().min(1),
    evidence: z.string().optional().default(''),
  }),
]);

const incomingChecklistSchema = z.object({
  id: z.string().min(1).optional(),
  task: z.string().min(1),
  status: z.enum(['confirmed', 'needs_clarification']).default('needs_clarification'),
  evidence: z.string().nullable().optional(),
});

export const incomingAnalysisSchema = z.object({
  confirmed: z.array(confirmedItemSchema).max(50).default([]),
  unclear: z.array(unclearItemSchema).max(50).default([]),
  missing: z.array(missingItemSchema).max(50).default([]),
  brief: z.object({
    overview: z.string().min(1).max(4000),
    confirmedDeliverables: z.array(incomingDeliverableSchema).max(50).optional().default([]),
    confirmedDeliverableItems: z.array(incomingDeliverableSchema).max(50).optional(),
    unverifiedDeliverableItems: z.array(incomingDeliverableSchema).max(50).optional(),
    unresolvedNote: z.string().min(1).max(4000),
  }),
  checklist: z.array(incomingChecklistSchema).max(100).default([]),
  clientQuestions: z.array(clientQuestionSchema).max(20).default([]),
});

export const editableBriefStateSchema = z.record(z.string(), z.unknown());
export const editableChecklistStateSchema = z.array(z.record(z.string(), z.unknown())).max(200);
export const editableQuestionsStateSchema = z.array(z.record(z.string(), z.unknown())).max(100);

export const createProjectSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { message: 'Project title is required.' })
    .max(160, { message: 'Project title must be at most 160 characters long.' }),
  requestText: analyzeRequestSchema.shape.requestText,
  analysis: incomingAnalysisSchema,
  brief: editableBriefStateSchema.optional(),
  checklist: editableChecklistStateSchema.optional(),
  questions: editableQuestionsStateSchema.optional(),
  sourceLanguage: sourceLanguageSchema,
  outputLanguage: outputLanguageSchema,
  modelUsed: z.string().trim().max(120).optional().nullable(),
  detectedLang: z.string().trim().max(16).optional().nullable(),
});

export const updateWorkspaceSchema = z.object({
  brief: editableBriefStateSchema,
  checklist: editableChecklistStateSchema,
  questions: editableQuestionsStateSchema,
  label: z
    .string()
    .trim()
    .max(120, { message: 'Version label must be at most 120 characters long.' })
    .optional()
    .nullable(),
  changeSummary: z
    .string()
    .trim()
    .max(500, { message: 'Change summary must be at most 500 characters long.' })
    .optional()
    .nullable(),
});
