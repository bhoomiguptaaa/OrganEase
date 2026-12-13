'use strict';

const { z } = require('zod');

const RESOURCE_CATEGORIES = ['awareness', 'faq', 'official_link'];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Removes anything that could execute in a browser. Deliberately dependency
 * free: the body is a restricted Markdown subset, not HTML, so stripping tags
 * and dangerous schemes is enough and avoids adding a sanitiser package.
 *
 * - drops <script>/<style> blocks and their contents
 * - strips every remaining HTML tag (no raw HTML is allowed at all), which
 *   also removes inline event handlers since they cannot exist without a tag
 * - neutralises javascript:, data: and vbscript: schemes
 * - strips numeric character entities, which are a common obfuscation vector
 *
 * Prose is preserved: only markup is removed.
 */
function sanitizeBody(input) {
  return String(input)
    .replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*\/?\s*[a-z][^>]*>/gi, '')
    .replace(/(?:javascript|vbscript|data)\s*:/gi, '')
    .replace(/&#(?:x[0-9a-f]+|[0-9]+);?/gi, '')
    .trim();
}

/**
 * Empty is allowed (only official links need a URL). Anything else must be an
 * absolute https URL: plain http, javascript: and data: are all rejected.
 */
const externalUrl = z
  .string()
  .trim()
  .max(2000, 'External URL must be at most 2000 characters')
  .optional()
  .refine(
    (value) => {
      if (value === undefined || value === '') {
        return true;
      }

      try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname.length > 0;
      } catch {
        return false;
      }
    },
    { message: 'External URL must be an absolute https:// URL' }
  );

const sanitizedBody = z
  .string({ message: 'Body is required' })
  .trim()
  .max(10000, 'Body must be at most 10000 characters')
  .transform(sanitizeBody)
  .refine((value) => value.length > 0, {
    message: 'Body must contain text after unsafe markup is removed',
  });

const resourceFields = {
  title: z
    .string({ message: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  slug: z
    .string({ message: 'Slug is required' })
    .trim()
    .toLowerCase()
    .regex(SLUG_PATTERN, 'Slug must be lowercase kebab-case, e.g. donor-awareness'),
  summary: z
    .string({ message: 'Summary is required' })
    .trim()
    .min(1, 'Summary is required')
    .max(500, 'Summary must be at most 500 characters'),
  body: sanitizedBody,
  category: z.enum(RESOURCE_CATEGORIES, {
    message: 'Category must be one of awareness, faq or official_link',
  }),
  externalUrl,
  isPublished: z.boolean().optional(),
  sortOrder: z
    .number()
    .int('Sort order must be an integer')
    .min(0, 'Sort order must not be negative')
    .optional(),
};

const createResourceSchema = z.object(resourceFields);

/** PATCH: every field optional, but an empty update is rejected. */
const updateResourceSchema = z
  .object({
    title: resourceFields.title.optional(),
    slug: resourceFields.slug.optional(),
    summary: resourceFields.summary.optional(),
    body: sanitizedBody.optional(),
    category: resourceFields.category.optional(),
    externalUrl: resourceFields.externalUrl,
    isPublished: resourceFields.isPublished,
    sortOrder: resourceFields.sortOrder,
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

module.exports = { createResourceSchema, updateResourceSchema, sanitizeBody };
