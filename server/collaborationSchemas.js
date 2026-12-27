import { z } from 'zod';
import {
  DEFAULT_EXPIRES_IN_DAYS,
  MAX_EXPIRES_IN_DAYS,
  MIN_EXPIRES_IN_DAYS,
} from './utils/shareTokens.js';

export const shareIdSchema = z.string().uuid({ message: 'Invalid share identifier.' });

export const sharePermissionsSchema = z
  .object({
    canComment: z.boolean().default(true),
    canDecide: z.boolean().default(true),
  })
  .strict();

export const createShareSchema = z.object({
  versionNumber: z.coerce
    .number()
    .int()
    .min(1, { message: 'Version number must be a positive integer.' })
    .max(100000),
  expiresInDays: z
    .number({
      error: () =>
        `Expiration must be an integer between ${MIN_EXPIRES_IN_DAYS} and ${MAX_EXPIRES_IN_DAYS} days.`,
    })
    .int({
      message: `Expiration must be a whole number of days between ${MIN_EXPIRES_IN_DAYS} and ${MAX_EXPIRES_IN_DAYS}.`,
    })
    .min(MIN_EXPIRES_IN_DAYS, {
      message: `Expiration must be at least ${MIN_EXPIRES_IN_DAYS} day.`,
    })
    .max(MAX_EXPIRES_IN_DAYS, {
      message: `Expiration cannot exceed ${MAX_EXPIRES_IN_DAYS} days.`,
    })
    .default(DEFAULT_EXPIRES_IN_DAYS),
  permissions: sharePermissionsSchema
    .optional()
    .default({ canComment: true, canDecide: true }),
});

export const targetTypeSchema = z.enum([
  'brief',
  'deliverable',
  'checklist',
  'question',
  'missing',
  'unclear',
]);

export const decisionTypeSchema = z.enum([
  'comment',
  'confirm',
  'defer',
  'request_change',
]);

export const createDecisionSchema = z
  .object({
    targetType: targetTypeSchema,
    targetId: z
      .string()
      .trim()
      .min(1, { message: 'Target ID is required.' })
      .max(128, { message: 'Target ID must be at most 128 characters.' }),
    decision: decisionTypeSchema,
    comment: z
      .string()
      .trim()
      .max(2000, { message: 'Comment must be at most 2000 characters.' })
      .nullable()
      .optional()
      .default(null),
    reviewerName: z
      .string()
      .trim()
      .min(1, { message: 'Reviewer name is required.' })
      .max(120, { message: 'Reviewer name must be at most 120 characters.' }),
    reviewerEmail: z
      .string()
      .trim()
      .email({ message: 'Please provide a valid email address.' })
      .max(254, { message: 'Reviewer email must be at most 254 characters.' })
      .nullable()
      .optional()
      .default(null),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'comment' && (!val.comment || val.comment.trim().length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['comment'],
        message: 'A comment message is required when decision is "comment".',
      });
    }
  });
