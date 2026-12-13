'use strict';

const mongoose = require('mongoose');

const DonorRegistration = require('../models/DonorRegistration');
const { AppError } = require('../middleware/errorHandler');

const DUPLICATE_KEY_ERROR = 11000;
const WITHDRAWABLE_STATUSES = ['pending', 'under_review'];
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/** Fields only administrators may see or set. */
const ADMIN_ONLY_FIELDS = ['reviewNote', 'decidedBy', 'decidedAt'];

function notFound() {
  return new AppError('Donor registration not found', 404, {
    code: 'REGISTRATION_NOT_FOUND',
  });
}

function toPlain(doc) {
  return doc.toObject ? doc.toObject() : doc;
}

/** User-facing view: never leaks admin notes or decision metadata. */
function toUserView(doc) {
  const registration = toPlain(doc);

  for (const field of ADMIN_ONLY_FIELDS) {
    delete registration[field];
  }

  return registration;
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
 * Registers interest for a user. One active document per user is enforced by
 * the unique index, so a repeated submission is a 409 rather than a duplicate.
 */
async function createForUser(userId, { declaration, note }) {
  try {
    const registration = await DonorRegistration.create({
      user: userId,
      status: 'pending',
      declaration: declaration === true,
      acceptedAt: new Date(),
      note: note || '',
    });

    return toUserView(registration);
  } catch (err) {
    if (err && err.code === DUPLICATE_KEY_ERROR) {
      throw new AppError('Donor registration already exists', 409, {
        code: 'REGISTRATION_EXISTS',
      });
    }

    throw err;
  }
}

/**
 * The caller's own registration. 404 when they have not registered, so the
 * client can distinguish "no registration" from a failed request.
 */
async function getForUser(userId) {
  const registration = await DonorRegistration.findOne({ user: userId });

  if (!registration) {
    throw notFound();
  }

  return toUserView(registration);
}

/** Withdrawal is only possible before an administrator has decided. */
async function withdrawForUser(userId) {
  const registration = await DonorRegistration.findOne({ user: userId });

  if (!registration) {
    throw notFound();
  }

  if (!WITHDRAWABLE_STATUSES.includes(registration.status)) {
    throw new AppError('This registration can no longer be withdrawn', 409, {
      code: 'CANNOT_WITHDRAW',
    });
  }

  registration.status = 'withdrawn';
  await registration.save();

  return toUserView(registration);
}

/**
 * Admin list with filters and pagination.
 *
 * @param {{ status?: string, page?: number|string, limit?: number|string }} [options]
 */
async function listAll({ status, page, limit } = {}) {
  const { page: safePage, limit: safeLimit } = normalizePagination({ page, limit });
  const filter = status ? { status } : {};

  const [items, total] = await Promise.all([
    DonorRegistration.find(filter)
      .populate('user', 'name email')
      .populate('decidedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    DonorRegistration.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit) || 0,
    },
  };
}

/**
 * Applies an administrator decision. A withdrawn registration is owned by the
 * user's intent and is never reopened or re-decided here.
 */
async function adminUpdate(registrationId, adminUserId, { status, reviewNote }) {
  if (!mongoose.isValidObjectId(registrationId)) {
    throw notFound();
  }

  const registration = await DonorRegistration.findById(registrationId);

  if (!registration) {
    throw notFound();
  }

  if (registration.status === 'withdrawn') {
    throw new AppError('A withdrawn registration cannot be modified', 409, {
      code: 'CANNOT_MODIFY',
    });
  }

  registration.status = status;
  if (reviewNote !== undefined) {
    registration.reviewNote = reviewNote;
  }
  registration.decidedBy = adminUserId;
  registration.decidedAt = new Date();

  await registration.save();
  await registration.populate([
    { path: 'user', select: 'name email' },
    { path: 'decidedBy', select: 'name email' },
  ]);

  return toPlain(registration);
}

module.exports = {
  createForUser,
  getForUser,
  withdrawForUser,
  listAll,
  adminUpdate,
};
