'use strict';

const { z } = require('zod');

const ASSISTANCE_TOPICS = ['donation_process', 'documentation', 'official_guidance', 'other'];
const ASSISTANCE_STATUSES = ['submitted', 'in_review', 'awaiting_user', 'resolved', 'closed'];

/**
 * User input. Unknown keys are stripped by Zod's default object mode, so a
 * body containing `status`, `adminNote` or `history` cannot reach the service.
 */
const createAssistanceRequestSchema = z.object({
  topic: z.enum(ASSISTANCE_TOPICS, {
    message: 'Topic must be one of donation_process, documentation, official_guidance or other',
  }),
  message: z
    .string({ message: 'Message is required' })
    .trim()
    .min(20, 'Message must be at least 20 characters')
    .max(2000, 'Message must be at most 2000 characters'),
});

/** Admin update: the status and the internal note only. */
const adminUpdateAssistanceRequestSchema = z.object({
  status: z.enum(ASSISTANCE_STATUSES, {
    message:
      'Status must be one of submitted, in_review, awaiting_user, resolved or closed',
  }),
  adminNote: z
    .string()
    .trim()
    .max(1000, 'Admin note must be at most 1000 characters')
    .optional(),
});

module.exports = { createAssistanceRequestSchema, adminUpdateAssistanceRequestSchema };
