'use strict';

const express = require('express');

const {
  createAssistanceRequestController,
  createAdminAssistanceRequestController,
} = require('../controllers/assistanceRequest.controller');
const { validateBody } = require('../middleware/validate');
const {
  createAssistanceRequestSchema,
  adminUpdateAssistanceRequestSchema,
} = require('../validators/assistanceRequest.validator');
const { requireAuth, requireRole } = require('../middleware/auth');
const { csrfProtection } = require('../middleware/csrf');

/**
 * User routes: mounted at /api/assistance-requests.
 *
 * @param {{ JWT_SECRET: string, COOKIE_SECURE: boolean, CLIENT_ORIGIN: string }} config
 */
function createAssistanceRequestRouter(config) {
  const router = express.Router();
  const controller = createAssistanceRequestController();

  router.get('/me', requireAuth(config), controller.listMine);
  router.get('/me/:id', requireAuth(config), controller.getMine);

  router.post(
    '/',
    requireAuth(config),
    csrfProtection(config),
    validateBody(createAssistanceRequestSchema),
    controller.create
  );

  return router;
}

/**
 * Admin routes: mounted at /api/admin/assistance-requests.
 *
 * @param {{ JWT_SECRET: string, COOKIE_SECURE: boolean, CLIENT_ORIGIN: string }} config
 */
function createAdminAssistanceRequestRouter(config) {
  const router = express.Router();
  const controller = createAdminAssistanceRequestController();

  router.get('/', requireAuth(config), requireRole('admin'), controller.list);
  router.get('/:id', requireAuth(config), requireRole('admin'), controller.getById);

  router.patch(
    '/:id/status',
    requireAuth(config),
    requireRole('admin'),
    csrfProtection(config),
    validateBody(adminUpdateAssistanceRequestSchema),
    controller.updateStatus
  );

  return router;
}

module.exports = { createAssistanceRequestRouter, createAdminAssistanceRequestRouter };
