'use strict';

const { z } = require('zod');

/**
 * Registration of interest. Unknown keys are stripped, so nothing beyond the
 * declaration and an optional note can reach the service.
 */
const createDonorRegistrationSchema = z.object({
  declaration: z.literal(true, {
    message: 'The declaration must be accepted to register interest',
  }),
  note: z
    .string()
    .trim()
    .max(500, 'Note must be at most 500 characters')
    .optional(),
});

/**
 * Admin decision. `withdrawn` is intentionally excluded: only the user may
 * withdraw, and the service refuses to modify a withdrawn registration.
 */
const adminUpdateDonorRegistrationSchema = z.object({
  status: z.enum(['pending', 'under_review', 'reviewed', 'rejected'], {
    message: 'Status must be one of pending, under_review, reviewed or rejected',
  }),
  reviewNote: z
    .string()
    .trim()
    .max(1000, 'Review note must be at most 1000 characters')
    .optional(),
});

module.exports = { createDonorRegistrationSchema, adminUpdateDonorRegistrationSchema };
