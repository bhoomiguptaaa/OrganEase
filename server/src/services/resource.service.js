'use strict';

const mongoose = require('mongoose');

const Resource = require('../models/Resource');
const { AppError } = require('../middleware/errorHandler');

const DUPLICATE_KEY_ERROR = 11000;

function notFound() {
  return new AppError('Resource not found', 404, { code: 'RESOURCE_NOT_FOUND' });
}

function slugExists() {
  return new AppError('A resource with this slug already exists', 409, {
    code: 'SLUG_EXISTS',
  });
}

function isDuplicateKey(err) {
  return Boolean(err && err.code === DUPLICATE_KEY_ERROR);
}

/**
 * Published resources only, in display order (sortOrder asc, then newest).
 *
 * @param {{ category?: string }} [options]
 */
async function listPublished({ category } = {}) {
  const filter = { isPublished: true };
  if (category) {
    filter.category = category;
  }

  return Resource.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean();
}

/** Drafts are invisible to the public API: they answer 404, not 403. */
async function getPublishedBySlug(slug) {
  const resource = await Resource.findOne({ slug: String(slug).trim().toLowerCase(), isPublished: true }).lean();

  if (!resource) {
    throw notFound();
  }

  return resource;
}

/** Admin list including drafts, with the editor populated. */
async function listAllAdmin({ category, isPublished } = {}) {
  const filter = {};
  if (category) {
    filter.category = category;
  }
  if (isPublished === 'true' || isPublished === true) {
    filter.isPublished = true;
  } else if (isPublished === 'false' || isPublished === false) {
    filter.isPublished = false;
  }

  return Resource.find(filter)
    .populate('updatedBy', 'name email')
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();
}

async function createResource(adminUserId, data) {
  try {
    const resource = await Resource.create({ ...data, updatedBy: adminUserId });
    return resource.toObject();
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw slugExists();
    }
    throw err;
  }
}

/**
 * Applies a partial update. Fields are assigned explicitly so an undefined
 * value never overwrites stored content, and the editor is always recorded.
 */
async function updateResource(resourceId, adminUserId, data) {
  if (!mongoose.isValidObjectId(resourceId)) {
    throw notFound();
  }

  const resource = await Resource.findById(resourceId);

  if (!resource) {
    throw notFound();
  }

  for (const field of [
    'title',
    'slug',
    'summary',
    'body',
    'category',
    'externalUrl',
    'isPublished',
    'sortOrder',
  ]) {
    if (data[field] !== undefined) {
      resource[field] = data[field];
    }
  }

  resource.updatedBy = adminUserId;

  try {
    await resource.save();
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw slugExists();
    }
    throw err;
  }

  return resource.toObject();
}

async function deleteResource(resourceId) {
  if (!mongoose.isValidObjectId(resourceId)) {
    throw notFound();
  }

  const deleted = await Resource.findByIdAndDelete(resourceId);

  if (!deleted) {
    throw notFound();
  }

  return deleted.toObject();
}

module.exports = {
  listPublished,
  getPublishedBySlug,
  listAllAdmin,
  createResource,
  updateResource,
  deleteResource,
};
