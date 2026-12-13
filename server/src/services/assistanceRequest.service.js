'use strict';

const mongoose = require('mongoose');

const AssistanceRequest = require('../models/AssistanceRequest');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function notFound() {
  return new AppError('Assistance request not found', 404, {
    code: 'REQUEST_NOT_FOUND',
  });
}

function normalizePagination({ page, limit } = {}) {
  const parsedPage = Number.parseInt(page, 10);
  const parsedLimit = Number.parseInt(limit, 10);

  return {
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    limit:
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, MAX_PAGE_SIZE)
        : DEFAULT_PAGE_SIZE,
  };
}

/**
 * User-facing view: hides the internal note and the actor on each history
 * entry, which are administrative details.
 */
function toUserView(doc) {
  const request = doc.toObject ? doc.toObject() : doc;

  delete request.adminNote;
  request.history = (request.history || []).map((entry) => {
    const visible = { ...entry };
    delete visible.changedBy;
    return visible;
  });

  return request;
}

function paginationMeta(page, limit, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) || 0 };
}

/**
 * Submits a request for help. The status is server-assigned and the initial
 * history entry records the submission.
 */
async function createForUser(userId, { topic, message }) {
  const now = new Date();

  const request = await AssistanceRequest.create({
    user: userId,
    topic,
    message,
    status: 'submitted',
    history: [{ status: 'submitted', note: '', changedBy: userId, changedAt: now }],
  });

  return toUserView(request);
}

/** The caller's own requests, newest first. */
async function listForUser(userId, { status, page, limit } = {}) {
  const { page: safePage, limit: safeLimit } = normalizePagination({ page, limit });
  const filter = { user: userId };
  if (status) {
    filter.status = status;
  }

  const [items, total] = await Promise.all([
    AssistanceRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    AssistanceRequest.countDocuments(filter),
  ]);

  return {
    items: items.map(toUserView),
    pagination: paginationMeta(safePage, safeLimit, total),
  };
}

/**
 * One of the caller's requests. Ownership is part of the query, so another
 * user's record is indistinguishable from a missing one (404).
 */
async function getForUserById(userId, requestId) {
  if (!mongoose.isValidObjectId(requestId)) {
    throw notFound();
  }

  const request = await AssistanceRequest.findOne({ _id: requestId, user: userId });

  if (!request) {
    throw notFound();
  }

  return toUserView(request);
}

/** Admin list with filters and pagination. */
async function listAll({ status, topic, page, limit } = {}) {
  const { page: safePage, limit: safeLimit } = normalizePagination({ page, limit });
  const filter = {};
  if (status) {
    filter.status = status;
  }
  if (topic) {
    filter.topic = topic;
  }

  const [items, total] = await Promise.all([
    AssistanceRequest.find(filter)
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    AssistanceRequest.countDocuments(filter),
  ]);

  return {
    items,
    pagination: paginationMeta(safePage, safeLimit, total),
  };
}

/** Admin detail, including adminNote and full history. */
async function adminGetById(requestId) {
  if (!mongoose.isValidObjectId(requestId)) {
    throw notFound();
  }

  const request = await AssistanceRequest.findById(requestId)
    .populate('user', 'name email')
    .populate('history.changedBy', 'name email')
    .lean();

  if (!request) {
    throw notFound();
  }

  return request;
}

/**
 * Applies an admin status change. The previous history entries are never
 * touched: the new state is appended.
 */
async function adminUpdate(requestId, adminUserId, { status, adminNote }) {
  if (!mongoose.isValidObjectId(requestId)) {
    throw notFound();
  }

  const request = await AssistanceRequest.findById(requestId);

  if (!request) {
    throw notFound();
  }

  request.status = status;
  if (adminNote !== undefined) {
    request.adminNote = adminNote;
  }
  request.history.push({
    status,
    note: adminNote || '',
    changedBy: adminUserId,
    changedAt: new Date(),
  });

  await request.save();
  await request.populate([
    { path: 'user', select: 'name email' },
    { path: 'history.changedBy', select: 'name email' },
  ]);

  return request.toObject();
}

module.exports = {
  createForUser,
  listForUser,
  getForUserById,
  listAll,
  adminGetById,
  adminUpdate,
};
