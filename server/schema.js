import { z } from 'zod';

export const sourceLanguageSchema = z.enum(['auto', 'en', 'hi', 'gu']);

export const outputLanguageSchema = z.enum(['en', 'hi', 'gu']);

export const detectedLanguageSchema = z.enum(['hi', 'gu', 'mixed', 'unknown']);

export const languageMetaSchema = z.object({
  sourceLanguage: sourceLanguageSchema,
  outputLanguage: outputLanguageSchema,
  detectedLanguage: detectedLanguageSchema,
  isMixed: z.boolean(),
});

export const analyzeRequestSchema = z.object({
  requestText: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'requestText is required.'
          : 'requestText must be a string.',
    })
    .refine((value) => value.trim().length >= 5, {
      message: 'requestText must be at least 5 characters long.',
    })
    .refine((value) => value.length <= 5000, {
      message: 'requestText must be at most 5000 characters long.',
    }),
  sourceLanguage: sourceLanguageSchema.default('auto'),
  outputLanguage: outputLanguageSchema.default('en'),
});

export const evidenceSpanSchema = z.object({
  start: z.number().int().nonnegative().nullable(),
  end: z.number().int().nonnegative().nullable(),
  verified: z.boolean(),
  status: z.enum(['verified', 'ambiguous', 'not_found', 'invalid']),
});

export const confirmedItemSchema = z.object({
  item: z.string().min(1),
  evidence: z.string().min(1),
  evidenceTranslation: z.string().nullable().optional(),
  reason: z.string().min(1),
});

export const unclearItemSchema = z.object({
  term: z.string().min(1),
  evidence: z.string().min(1),
  evidenceTranslation: z.string().nullable().optional(),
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

// Gemini brief schema: every proposed deliverable must cite its supporting verbatim quote
export const geminiDeliverableSchema = z.object({
  text: z.string().min(1),
  evidence: z.string(),
});

export const geminiBriefSchema = z.object({
  overview: z.string().min(1),
  confirmedDeliverables: z.array(geminiDeliverableSchema),
  unresolvedNote: z.string().min(1),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1),
  task: z.string().min(1),
  status: z.enum(['confirmed', 'needs_clarification']),
});

export const geminiChecklistItemSchema = checklistItemSchema.extend({
  evidence: z.string().nullable().optional(),
});

export const clientQuestionSchema = z.object({
  priority: z.number().int().min(1),
  question: z.string().min(1),
  category: z.string().min(1),
});

// Schema used strictly to validate raw JSON returned by Gemini (no model-provided offsets)
export const geminiAnalysisResponseSchema = z.object({
  confirmed: z.array(confirmedItemSchema),
  unclear: z.array(unclearItemSchema),
  missing: z.array(missingItemSchema),
  brief: geminiBriefSchema,
  checklist: z.array(geminiChecklistItemSchema),
  clientQuestions: z.array(clientQuestionSchema).max(6),
});

// Enriched API response schema after deterministic server-side evidence & provenance resolution
export const resolvedConfirmedItemSchema = confirmedItemSchema.extend({
  id: z.string().min(1),
  evidenceSpan: evidenceSpanSchema,
  verificationStatus: z.enum(['verified_quote', 'unverified_quote']),
});

export const resolvedUnclearItemSchema = unclearItemSchema.extend({
  id: z.string().min(1),
  evidenceSpan: evidenceSpanSchema,
  termSpan: evidenceSpanSchema,
  verificationStatus: z.enum([
    'verified_term',
    'verified_evidence_only',
    'unverified_quote',
  ]),
});

export const deliverableProvenanceItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  evidence: z.string(),
  evidenceSpan: evidenceSpanSchema,
  linkedConfirmedIds: z.array(z.string()),
  provenanceStatus: z.enum(['evidence_backed', 'unverified_suggestion']),
  unverifiedReason: z
    .enum([
      'no_supporting_evidence',
      'quote_not_found',
      'ambiguous_quote',
      'not_linked_to_confirmed',
    ])
    .nullable(),
});

export const resolvedChecklistItemSchema = checklistItemSchema.extend({
  originalStatus: z.enum(['confirmed', 'needs_clarification']),
  evidence: z.string().nullable(),
  evidenceSpan: evidenceSpanSchema.nullable(),
  linkedConfirmedIds: z.array(z.string()),
  provenanceStatus: z.enum([
    'evidence_backed',
    'unverified_downgraded',
    'needs_clarification',
  ]),
  unverifiedReason: z
    .enum([
      'no_supporting_evidence',
      'quote_not_found',
      'ambiguous_quote',
      'not_linked_to_confirmed',
    ])
    .nullable(),
});

export const enrichedBriefSchema = briefSchema.extend({
  confirmedDeliverableItems: z.array(deliverableProvenanceItemSchema).default([]),
  unverifiedSuggestions: z.array(z.string().min(1)).default([]),
  unverifiedDeliverableItems: z.array(deliverableProvenanceItemSchema).default([]),
  overviewStatus: z
    .enum([
      'ai_draft_from_verified_quotes',
      'ai_draft_needs_review',
      'unverified_no_confirmed_evidence',
    ])
    .default('ai_draft_needs_review'),
  overviewNote: z.string().default(''),
  overviewDraft: z.string().nullable().default(null),
});

export const analysisMetaSchema = z.object({
  totalConfirmedCount: z.number().int().nonnegative(),
  verifiedConfirmedCount: z.number().int().nonnegative(),
  unverifiedConfirmedCount: z.number().int().nonnegative(),
  totalUnclearCount: z.number().int().nonnegative(),
  verifiedUnclearTermCount: z.number().int().nonnegative(),
  unverifiedUnclearCount: z.number().int().nonnegative(),
  verifiedDeliverableCount: z.number().int().nonnegative().default(0),
  unverifiedDeliverableCount: z.number().int().nonnegative().default(0),
  downgradedChecklistCount: z.number().int().nonnegative().default(0),
});

export const analysisResponseSchema = z.object({
  confirmed: z.array(resolvedConfirmedItemSchema),
  unclear: z.array(resolvedUnclearItemSchema),
  missing: z.array(missingItemSchema),
  brief: enrichedBriefSchema,
  checklist: z.array(resolvedChecklistItemSchema),
  clientQuestions: z.array(clientQuestionSchema).max(6),
  meta: analysisMetaSchema,
  languageMeta: languageMetaSchema.optional(),
});
