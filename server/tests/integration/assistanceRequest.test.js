'use strict';

const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../../src/app');
const User = require('../../src/models/User');
const AssistanceRequest = require('../../src/models/AssistanceRequest');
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

// Same driver/Jest workaround as the other integration suites.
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
  await AssistanceRequest.init();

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
  await AssistanceRequest.deleteMany({});
  await User.deleteMany({});
});

const USER_PASSWORD = 'longpassword1';
const VALID_MESSAGE = 'I would like guidance on the documentation required to register.';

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

async function csrfToken(agent) {
  const res = await agent.get('/api/auth/csrf-token');
  return res.body.csrfToken;
}

async function submitRequest(agent, body) {
  const token = await csrfToken(agent);
  return agent.post('/api/assistance-requests').set('x-csrf-token', token).send(body);
}

async function createRequest(agent, body = { topic: 'documentation', message: VALID_MESSAGE }) {
  const res = await submitRequest(agent, body);
  expect(res.status).toBe(201);
  return res.body.request;
}

async function adminPatch(agent, requestId, body) {
  const token = await csrfToken(agent);
  return agent
    .patch(`/api/admin/assistance-requests/${requestId}/status`)
    .set('x-csrf-token', token)
    .send(body);
}

describe('POST /api/assistance-requests', () => {
  it('rejects an unauthenticated request with 401', async () => {
    const res = await request(app)
      .post('/api/assistance-requests')
      .send({ topic: 'other', message: VALID_MESSAGE });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a request without a CSRF token', async () => {
    const agent = await registeredUser();

    const res = await agent
      .post('/api/assistance-requests')
      .send({ topic: 'other', message: VALID_MESSAGE });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects an invalid topic and a too-short message', async () => {
    const agent = await registeredUser();

    const res = await submitRequest(agent, { topic: 'hospital_referral', message: 'too short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.topic).toMatch(/Topic must be one of/);
    expect(res.body.error.details.message).toMatch(/at least 20 characters/);
  });

  it('creates a submitted request with an initial history entry', async () => {
    const agent = await registeredUser();

    const res = await submitRequest(agent, {
      topic: 'official_guidance',
      message: `  ${VALID_MESSAGE}  `,
    });

    expect(res.status).toBe(201);
    expect(res.body.request).toMatchObject({
      topic: 'official_guidance',
      status: 'submitted',
      message: VALID_MESSAGE,
    });
    expect(res.body.request.history).toHaveLength(1);
    expect(res.body.request.history[0]).toMatchObject({ status: 'submitted', note: '' });
    expect(res.body.request.history[0].changedBy).toBeUndefined();
  });

  it('strips an injected status and adminNote', async () => {
    const agent = await registeredUser();

    const res = await submitRequest(agent, {
      topic: 'other',
      message: VALID_MESSAGE,
      status: 'resolved',
      adminNote: 'injected by user',
      history: [{ status: 'closed' }],
    });

    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe('submitted');

    const stored = await AssistanceRequest.findById(res.body.request._id);
    expect(stored.status).toBe('submitted');
    expect(stored.adminNote).toBe('');
    expect(stored.history).toHaveLength(1);
  });

  it('allows the same user to submit several requests', async () => {
    const agent = await registeredUser();

    await createRequest(agent);
    await createRequest(agent, { topic: 'other', message: VALID_MESSAGE });

    const list = await agent.get('/api/assistance-requests/me');

    expect(list.status).toBe(200);
    expect(list.body.requests).toHaveLength(2);
  });
});

describe('user list and detail', () => {
  it('lists only the caller’s requests, newest first', async () => {
    const userA = await registeredUser('a');
    const userB = await registeredUser('b');

    const first = await createRequest(userA);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await createRequest(userA, { topic: 'other', message: VALID_MESSAGE });
    await createRequest(userB);

    const listA = await userA.get('/api/assistance-requests/me');

    expect(listA.status).toBe(200);
    expect(listA.body.requests).toHaveLength(2);
    expect(listA.body.requests[0]._id).toBe(second._id);
    expect(listA.body.requests[1]._id).toBe(first._id);
    expect(listA.body.pagination.total).toBe(2);

    const listB = await userB.get('/api/assistance-requests/me');
    expect(listB.body.requests).toHaveLength(1);
    expect(listB.body.requests[0]._id).not.toBe(second._id);
  });

  it('hides another user’s request behind a 404', async () => {
    const userA = await registeredUser('a');
    const userB = await registeredUser('b');
    const created = await createRequest(userA);

    const foreign = await userB.get(`/api/assistance-requests/me/${created._id}`);

    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('REQUEST_NOT_FOUND');
  });

  it('returns 404 for an invalid ObjectId', async () => {
    const agent = await registeredUser();

    const res = await agent.get('/api/assistance-requests/me/not-an-object-id');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('REQUEST_NOT_FOUND');
  });

  it('omits adminNote and history actors after an admin update', async () => {
    const agent = await registeredUser();
    const created = await createRequest(agent);
    const admin = await adminAgent();

    const updated = await adminPatch(admin, created._id, {
      status: 'in_review',
      adminNote: 'Internal: assign to volunteer team',
    });
    expect(updated.status).toBe(200);

    const detail = await agent.get(`/api/assistance-requests/me/${created._id}`);
    const list = await agent.get('/api/assistance-requests/me');

    for (const view of [detail.body.request, list.body.requests[0]]) {
      expect(view.status).toBe('in_review');
      expect(view.adminNote).toBeUndefined();
      expect(view.history).toHaveLength(2);
      expect(view.history.every((entry) => entry.changedBy === undefined)).toBe(true);
    }

    const stored = await AssistanceRequest.findById(created._id);
    expect(stored.adminNote).toBe('Internal: assign to volunteer team');
    expect(stored.history[1].changedBy).toBeTruthy();
  });
});

describe('admin assistance request endpoints', () => {
  it('blocks a normal user on list, detail and update', async () => {
    const agent = await registeredUser();
    const created = await createRequest(agent);

    const list = await agent.get('/api/admin/assistance-requests');
    const detail = await agent.get(`/api/admin/assistance-requests/${created._id}`);
    const patch = await adminPatch(agent, created._id, { status: 'in_review' });

    for (const res of [list, detail, patch]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('lists requests with populated users and supports filters', async () => {
    const userA = await registeredUser('a');
    const userB = await registeredUser('b');
    const first = await createRequest(userA, { topic: 'documentation', message: VALID_MESSAGE });
    await createRequest(userB, { topic: 'other', message: VALID_MESSAGE });

    const admin = await adminAgent();
    const decided = await adminPatch(admin, first._id, { status: 'in_review' });
    expect(decided.status).toBe(200);

    const all = await admin.get('/api/admin/assistance-requests');

    expect(all.status).toBe(200);
    expect(all.body.requests).toHaveLength(2);
    expect(all.body.pagination).toMatchObject({ page: 1, total: 2, pages: 1 });
    expect(all.body.requests[0].user).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(all.body.requests[0].user.passwordHash).toBeUndefined();

    const byStatus = await admin.get('/api/admin/assistance-requests?status=in_review');
    expect(byStatus.body.requests).toHaveLength(1);
    expect(byStatus.body.requests[0].status).toBe('in_review');

    const byTopic = await admin.get('/api/admin/assistance-requests?topic=other');
    expect(byTopic.body.requests).toHaveLength(1);
    expect(byTopic.body.requests[0].topic).toBe('other');
  });

  it('returns the full detail with adminNote and populated history actors', async () => {
    const agent = await registeredUser();
    const created = await createRequest(agent);
    const admin = await adminAgent();
    await adminPatch(admin, created._id, {
      status: 'awaiting_user',
      adminNote: 'Waiting for the applicant to send documents',
    });

    const res = await admin.get(`/api/admin/assistance-requests/${created._id}`);

    expect(res.status).toBe(200);
    expect(res.body.request.adminNote).toBe('Waiting for the applicant to send documents');
    expect(res.body.request.user).toMatchObject({
      name: 'User one',
      email: 'user.one@example.com',
    });
    expect(res.body.request.history).toHaveLength(2);
    expect(res.body.request.history[1].changedBy).toMatchObject({
      name: 'Site Admin',
      email: 'admin.admin@example.com',
    });
  });

  it('appends to history across two updates without overwriting', async () => {
    const agent = await registeredUser();
    const created = await createRequest(agent);
    const admin = await adminAgent();

    const first = await adminPatch(admin, created._id, {
      status: 'in_review',
      adminNote: 'first note',
    });
    const second = await adminPatch(admin, created._id, {
      status: 'resolved',
      adminNote: 'second note',
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.request.status).toBe('resolved');
    expect(second.body.request.adminNote).toBe('second note');

    const stored = await AssistanceRequest.findById(created._id);
    expect(stored.history).toHaveLength(3);
    expect(stored.history.map((entry) => entry.status)).toEqual([
      'submitted',
      'in_review',
      'resolved',
    ]);
    expect(stored.history.map((entry) => entry.note)).toEqual(['', 'first note', 'second note']);
  });

  it('returns 404 for invalid and nonexistent ids', async () => {
    const admin = await adminAgent();

    const invalid = await adminPatch(admin, 'not-an-object-id', { status: 'in_review' });
    const unknown = await adminPatch(admin, new mongoose.Types.ObjectId().toString(), {
      status: 'in_review',
    });
    const invalidDetail = await admin.get('/api/admin/assistance-requests/not-an-object-id');
    const unknownDetail = await admin.get(
      `/api/admin/assistance-requests/${new mongoose.Types.ObjectId().toString()}`
    );

    for (const res of [invalid, unknown, invalidDetail, unknownDetail]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('REQUEST_NOT_FOUND');
    }
  });
});
