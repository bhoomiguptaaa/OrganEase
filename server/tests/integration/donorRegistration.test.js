'use strict';

const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../../src/app');
const User = require('../../src/models/User');
const DonorRegistration = require('../../src/models/DonorRegistration');
const { connectDb, disconnectDb } = require('../../src/config/db');

jest.setTimeout(120000);

const config = {
  NODE_ENV: 'test',
  PORT: 8000,
  MONGO_URI: 'mongodb://127.0.0.1:27017/organease_test',
  JWT_SECRET: 'k'.repeat(40),
  CLIENT_ORIGIN: 'http://localhost:5173',
  COOKIE_SECURE: false,
};

// Same driver/Jest workaround as db.test.js and auth.test.js.
const realConnect = mongoose.connect.bind(mongoose);

let mongo;
let app;

beforeAll(async () => {
  jest.spyOn(mongoose, 'connect').mockImplementation((uri, options) =>
    realConnect(uri, { ...options, runtimeAdapters: { os: require('os') } })
  );

  mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri());
  await User.init();
  await DonorRegistration.init();

  app = createApp(config);
});

afterAll(async () => {
  await disconnectDb();
  if (mongo) {
    await mongo.stop();
  }
  jest.restoreAllMocks();
});

beforeEach(async () => {
  await DonorRegistration.deleteMany({});
  await User.deleteMany({});
});

const USER_PASSWORD = 'longpassword1';

async function registeredUser(suffix = 'one') {
  const agent = request.agent(app);
  await agent
    .post('/api/auth/register')
    .send({ name: `User ${suffix}`, email: `user.${suffix}@example.com`, password: USER_PASSWORD })
    .expect(201);
  return agent;
}

async function adminAgent(suffix = 'admin') {
  const email = `admin.${suffix}@example.com`;
  await User.create({
    name: 'Site Admin',
    email,
    passwordHash: await bcrypt.hash('adminpassword1', 4),
    role: 'admin',
  });

  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: 'adminpassword1' }).expect(200);
  return agent;
}

/** Fetches a fresh CSRF token for the agent (also refreshes its cookie). */
async function csrfToken(agent) {
  const res = await agent.get('/api/auth/csrf-token');
  return res.body.csrfToken;
}

async function submitRegistration(agent, body = { declaration: true }) {
  const token = await csrfToken(agent);
  return agent.post('/api/donor-registrations').set('x-csrf-token', token).send(body);
}

/** Submits and asserts 201, returning the registration payload. */
async function createRegistration(agent, body) {
  const res = await submitRegistration(agent, body);
  expect(res.status).toBe(201);
  return res.body.registration;
}

async function adminPatch(agent, registrationId, body) {
  const token = await csrfToken(agent);
  return agent
    .patch(`/api/admin/donor-registrations/${registrationId}/status`)
    .set('x-csrf-token', token)
    .send(body);
}

describe('POST /api/donor-registrations', () => {
  it('rejects an unauthenticated request with 401', async () => {
    const res = await request(app)
      .post('/api/donor-registrations')
      .send({ declaration: true });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a request without a CSRF token', async () => {
    const agent = await registeredUser();

    const res = await agent.post('/api/donor-registrations').send({ declaration: true });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects declaration: false with VALIDATION_ERROR', async () => {
    const agent = await registeredUser();

    const res = await submitRegistration(agent, { declaration: false });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.declaration).toMatch(/declaration/i);
  });

  it('creates a pending registration with acceptedAt and a trimmed note', async () => {
    const agent = await registeredUser();

    const res = await submitRegistration(agent, {
      declaration: true,
      note: '  Please contact me by email  ',
    });

    expect(res.status).toBe(201);
    expect(res.body.registration).toMatchObject({
      status: 'pending',
      note: 'Please contact me by email',
      declaration: true,
    });
    expect(res.body.registration.acceptedAt).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(res.body.registration.acceptedAt))).toBe(false);
    expect(res.body.registration.reviewNote).toBeUndefined();
    expect(res.body.registration.decidedBy).toBeUndefined();
    expect(res.body.registration.decidedAt).toBeUndefined();
  });

  it('rejects a second registration from the same user with 409', async () => {
    const agent = await registeredUser();
    await createRegistration(agent);

    const res = await submitRegistration(agent);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'REGISTRATION_EXISTS',
      message: 'Donor registration already exists',
    });
  });
});

describe('GET /api/donor-registrations/me', () => {
  it('returns 404 when the user has no registration', async () => {
    const agent = await registeredUser();

    const res = await agent.get('/api/donor-registrations/me');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REGISTRATION_NOT_FOUND');
  });

  it('returns the registration without any admin-only fields', async () => {
    const agent = await registeredUser();
    const created = await createRegistration(agent);

    const admin = await adminAgent();
    const decided = await adminPatch(admin, created._id, {
      status: 'under_review',
      reviewNote: 'Internal note: call the applicant',
    });
    expect(decided.status).toBe(200);

    const res = await agent.get('/api/donor-registrations/me');

    expect(res.status).toBe(200);
    expect(res.body.registration.status).toBe('under_review');
    expect(res.body.registration.reviewNote).toBeUndefined();
    expect(res.body.registration.decidedBy).toBeUndefined();
    expect(res.body.registration.decidedAt).toBeUndefined();

    // The admin-only data does exist server-side.
    const stored = await DonorRegistration.findById(created._id);
    expect(stored.reviewNote).toBe('Internal note: call the applicant');
    expect(stored.decidedBy).toBeTruthy();
    expect(stored.decidedAt).toBeInstanceOf(Date);
  });
});

describe('POST /api/donor-registrations/me/withdraw', () => {
  async function withdraw(agent) {
    const token = await csrfToken(agent);
    return agent.post('/api/donor-registrations/me/withdraw').set('x-csrf-token', token);
  }

  async function registrationFor(agent) {
    return createRegistration(agent);
  }

  it('withdraws a pending registration', async () => {
    const agent = await registeredUser();
    await registrationFor(agent);

    const res = await withdraw(agent);

    expect(res.status).toBe(200);
    expect(res.body.registration.status).toBe('withdrawn');
  });

  it('withdraws an under_review registration', async () => {
    const agent = await registeredUser();
    const registration = await registrationFor(agent);
    const admin = await adminAgent();
    const underReview = await adminPatch(admin, registration._id, { status: 'under_review' });
    expect(underReview.status).toBe(200);

    const res = await withdraw(agent);

    expect(res.status).toBe(200);
    expect(res.body.registration.status).toBe('withdrawn');
  });

  it.each(['reviewed', 'rejected'])('refuses to withdraw a %s registration', async (status) => {
    const agent = await registeredUser();
    const registration = await registrationFor(agent);
    const admin = await adminAgent();
    const decided = await adminPatch(admin, registration._id, { status });
    expect(decided.status).toBe(200);

    const res = await withdraw(agent);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_WITHDRAW');
  });

  it('returns 404 when the user has nothing to withdraw', async () => {
    const agent = await registeredUser();

    const res = await withdraw(agent);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REGISTRATION_NOT_FOUND');
  });
});

describe('admin donor registration endpoints', () => {
  it('blocks a normal user from listing and updating', async () => {
    const agent = await registeredUser();
    const registration = await createRegistration(agent);

    const listRes = await agent.get('/api/admin/donor-registrations');
    const patchRes = await adminPatch(agent, registration._id, {
      status: 'reviewed',
    });

    expect(listRes.status).toBe(403);
    expect(listRes.body.error.code).toBe('FORBIDDEN');
    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe('FORBIDDEN');
  });

  it('lists registrations with populated users and supports status filtering', async () => {
    const first = await registeredUser('one');
    const second = await registeredUser('two');
    const firstRegistration = await createRegistration(first);
    await createRegistration(second);

    const admin = await adminAgent();
    const decided = await adminPatch(admin, firstRegistration._id, {
      status: 'under_review',
    });
    expect(decided.status).toBe(200);

    const all = await admin.get('/api/admin/donor-registrations');

    expect(all.status).toBe(200);
    expect(all.body.registrations).toHaveLength(2);
    expect(all.body.pagination).toMatchObject({ page: 1, total: 2, pages: 1 });
    expect(all.body.registrations[0].user).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(all.body.registrations[0].user.passwordHash).toBeUndefined();

    const filtered = await admin.get('/api/admin/donor-registrations?status=under_review');

    expect(filtered.status).toBe(200);
    expect(filtered.body.registrations).toHaveLength(1);
    expect(filtered.body.registrations[0].status).toBe('under_review');
  });

  it('records an admin decision with decidedBy, decidedAt and reviewNote', async () => {
    const agent = await registeredUser();
    const registration = await createRegistration(agent);
    const admin = await adminAgent();

    const res = await adminPatch(admin, registration._id, {
      status: 'reviewed',
      reviewNote: ' Documents look complete ',
    });

    expect(res.status).toBe(200);
    expect(res.body.registration).toMatchObject({
      status: 'reviewed',
      reviewNote: 'Documents look complete',
    });
    expect(res.body.registration.decidedAt).toEqual(expect.any(String));
    expect(res.body.registration.decidedBy).toMatchObject({
      name: 'Site Admin',
      email: 'admin.admin@example.com',
    });

    const stored = await DonorRegistration.findById(registration._id);
    expect(stored.status).toBe('reviewed');
    expect(stored.decidedBy).toBeTruthy();
    expect(stored.decidedAt).toBeInstanceOf(Date);
  });

  it('returns 404 for an invalid or unknown registration id', async () => {
    const admin = await adminAgent();

    const invalid = await adminPatch(admin, 'not-an-object-id', { status: 'reviewed' });
    const unknown = await adminPatch(admin, new mongoose.Types.ObjectId().toString(), {
      status: 'reviewed',
    });

    expect(invalid.status).toBe(404);
    expect(invalid.body.error.code).toBe('REGISTRATION_NOT_FOUND');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('REGISTRATION_NOT_FOUND');
  });

  it('returns 409 CANNOT_MODIFY for a withdrawn registration', async () => {
    const agent = await registeredUser();
    const registration = await createRegistration(agent);

    const token = await csrfToken(agent);
    await agent
      .post('/api/donor-registrations/me/withdraw')
      .set('x-csrf-token', token)
      .expect(200);

    const admin = await adminAgent();
    const res = await adminPatch(admin, registration._id, {
      status: 'reviewed',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_MODIFY');
  });
});
