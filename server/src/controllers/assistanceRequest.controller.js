'use strict';

const {
  createForUser,
  listForUser,
  getForUserById,
  listAll,
  adminGetById,
  adminUpdate,
} = require('../services/assistanceRequest.service');

/** Forwards rejected promises to the central error handler. */
function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/** Identity always comes from req.user, never from the body or query. */
function createAssistanceRequestController() {
  return {
    create: asyncHandler(async (req, res) => {
      const request = await createForUser(req.user.id, req.body);

      return res.status(201).json({ request });
    }),

    listMine: asyncHandler(async (req, res) => {
      const result = await listForUser(req.user.id, {
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
      });

      return res.status(200).json({
        requests: result.items,
        pagination: result.pagination,
      });
    }),

    getMine: asyncHandler(async (req, res) => {
      const request = await getForUserById(req.user.id, req.params.id);

      return res.status(200).json({ request });
    }),
  };
}

function createAdminAssistanceRequestController() {
  return {
    list: asyncHandler(async (req, res) => {
      const result = await listAll({
        status: req.query.status,
        topic: req.query.topic,
        page: req.query.page,
        limit: req.query.limit,
      });

      return res.status(200).json({
        requests: result.items,
        pagination: result.pagination,
      });
    }),

    getById: asyncHandler(async (req, res) => {
      const request = await adminGetById(req.params.id);

      return res.status(200).json({ request });
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const request = await adminUpdate(req.params.id, req.user.id, req.body);

      return res.status(200).json({ request });
    }),
  };
}

module.exports = {
  createAssistanceRequestController,
  createAdminAssistanceRequestController,
};
