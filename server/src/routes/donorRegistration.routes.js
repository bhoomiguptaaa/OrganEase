'use strict';

const express = require('express');

const {
  createDonorRegistrationController,
  createAdminDonorRegistrationController,
} = require('../controllers/donorRegistration.controller');
const { validateBody } = require('../middleware/validate');
const {
  createDonorRegistrationSchema,
  adminUpdateDonorRegistrationSchema,
} = require('../validators/donorRegistration.validator');
const { requireAuth, requireRole } = require('../middleware/auth');
const { csrfProtection } = require('../middleware/csrf');

/**
 * User-facing routes: mounted at /api/donor-registrations.
 *
 * PATCH /me (edit while pending) is documented in architecture.md but its
 * service operation is not part of this task.
 *
 * @param {{ JWT_SECRET: string, COOKIE_SECURE: boolean, CLIENT_ORIGIN: string }} config
 */
function createDonorRegistrationRouter(config) {
  const router = express.Router();
  const controller = createDonorRegistrationController();

  router.get('/me', requireAuth(config), controller.getMine);

  router.post(
    '/',
    requireAuth(config),
    csrfProtection(config),
    validateBody(createDonorRegistrationSchema),
    controller.create
  );

  router.post(
    '/me/withdraw',
    requireAuth(config),
    csrfProtection(config),
    controller.withdraw
  );

  return router;
}

/**
 * Admin routes: mounted at /api/admin/donor-registrations.
 *
 * @param {{ JWT_SECRET: string, COOKIE_SECURE: boolean, CLIENT_ORIGIN: string }} config
 */
function createAdminDonorRegistrationRouter(config) {
  const router = express.Router();
  const controller = createAdminDonorRegistrationController();

  router.get('/', requireAuth(config), requireRole('admin'), controller.list);

  router.patch(
    '/:id/status',
    requireAuth(config),
    requireRole('admin'),
    csrfProtection(config),
    validateBody(adminUpdateDonorRegistrationSchema),
    controller.updateStatus
  );

  return router;
}

module.exports = { createDonorRegistrationRouter, createAdminDonorRegistrationRouter };
