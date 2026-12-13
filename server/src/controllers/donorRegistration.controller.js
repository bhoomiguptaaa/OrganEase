'use strict';

const {
  createForUser,
  getForUser,
  withdrawForUser,
  listAll,
  adminUpdate,
} = require('../services/donorRegistration.service');

/** Forwards rejected promises to the central error handler. */
function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * Identity always comes from req.user (set by requireAuth), never from the
 * body or query, so a caller cannot act on another user's registration.
 */
function createDonorRegistrationController() {
  return {
    create: asyncHandler(async (req, res) => {
      const registration = await createForUser(req.user.id, req.body);

      return res.status(201).json({ registration });
    }),

    getMine: asyncHandler(async (req, res) => {
      const registration = await getForUser(req.user.id);

      return res.status(200).json({ registration });
    }),

    withdraw: asyncHandler(async (req, res) => {
      const registration = await withdrawForUser(req.user.id);

      return res.status(200).json({ registration });
    }),
  };
}

function createAdminDonorRegistrationController() {
  return {
    list: asyncHandler(async (req, res) => {
      const result = await listAll({
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
      });

      return res.status(200).json({
        registrations: result.items,
        pagination: result.pagination,
      });
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const registration = await adminUpdate(req.params.id, req.user.id, req.body);

      return res.status(200).json({ registration });
    }),
  };
}

module.exports = {
  createDonorRegistrationController,
  createAdminDonorRegistrationController,
};
