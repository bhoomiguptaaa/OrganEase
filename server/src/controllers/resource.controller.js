'use strict';

const {
  listPublished,
  getPublishedBySlug,
  listAllAdmin,
  createResource,
  updateResource,
  deleteResource,
} = require('../services/resource.service');

/** Forwards rejected promises to the central error handler. */
function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/** Public, read-only handlers. */
function createResourceController() {
  return {
    listPublished: asyncHandler(async (req, res) => {
      const resources = await listPublished({ category: req.query.category });

      return res.status(200).json({ resources });
    }),

    getBySlug: asyncHandler(async (req, res) => {
      const resource = await getPublishedBySlug(req.params.slug);

      return res.status(200).json({ resource });
    }),
  };
}

/** Admin handlers; identity comes from req.user. */
function createAdminResourceController() {
  return {
    list: asyncHandler(async (req, res) => {
      const resources = await listAllAdmin({
        category: req.query.category,
        isPublished: req.query.isPublished,
      });

      return res.status(200).json({ resources });
    }),

    create: asyncHandler(async (req, res) => {
      const resource = await createResource(req.user.id, req.body);

      return res.status(201).json({ resource });
    }),

    update: asyncHandler(async (req, res) => {
      const resource = await updateResource(req.params.id, req.user.id, req.body);

      return res.status(200).json({ resource });
    }),

    remove: asyncHandler(async (req, res) => {
      const resource = await deleteResource(req.params.id);

      return res.status(200).json({
        message: 'Resource deleted successfully',
        resourceId: resource._id,
      });
    }),
  };
}

module.exports = { createResourceController, createAdminResourceController };
