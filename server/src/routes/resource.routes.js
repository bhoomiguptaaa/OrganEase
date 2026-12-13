'use strict';

const express = require('express');

const {
  createResourceController,
  createAdminResourceController,
} = require('../controllers/resource.controller');
const { validateBody } = require('../middleware/validate');
const { createResourceSchema, updateResourceSchema } = require('../validators/resource.validator');
const { requireAuth, requireRole } = require('../middleware/auth');
const { csrfProtection } = require('../middleware/csrf');

/**
 * Public routes: mounted at /api/resources. Published content only; drafts
 * surface as 404 from the service.
 */
function createResourceRouter() {
  const router = express.Router();
  const controller = createResourceController();

  router.get('/', controller.listPublished);
  router.get('/:slug', controller.getBySlug);

  return router;
}

/**
 * Admin routes: mounted at /api/admin/resources.
 *
 * @param {{ JWT_SECRET: string, COOKIE_SECURE: boolean, CLIENT_ORIGIN: string }} config
 */
function createAdminResourceRouter(config) {
  const router = express.Router();
  const controller = createAdminResourceController();

  router.get('/', requireAuth(config), requireRole('admin'), controller.list);

  router.post(
    '/',
    requireAuth(config),
    requireRole('admin'),
    csrfProtection(config),
    validateBody(createResourceSchema),
    controller.create
  );

  router.patch(
    '/:id',
    requireAuth(config),
    requireRole('admin'),
    csrfProtection(config),
    validateBody(updateResourceSchema),
    controller.update
  );

  router.delete(
    '/:id',
    requireAuth(config),
    requireRole('admin'),
    csrfProtection(config),
    controller.remove
  );

  return router;
}

module.exports = { createResourceRouter, createAdminResourceRouter };
