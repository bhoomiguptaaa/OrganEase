'use strict';

const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../../src/app');
const User = require('../../src/models/User');
const Resource = require('../../src/models/Resource');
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
  await Resource.init();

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
  await Resource.deleteMany({});
  await User.deleteMany({});
});

const USER_PASSWORD = 'longpassword1';

const BASE_RESOURCE = {
  title: 'Understanding Donation',
  slug: 'understanding-donation',
  summary: 'A short introduction to organ donation.',
  body: 'Organ donation is a generous act. This page explains the basics.',
  category: 'awareness',
};

function resourceFixture(overrides = {}) {
  return { ...BASE_RESOURCE, ...overrides };
}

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
  const user = await User.create({
    name: 'Site Admin',
    email,
    passwordHash: await bcrypt.hash('adminpassword1', 4),
    role: 'admin',
  });

  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: 'adminpassword1' }).expect(200);

  return { agent, user };
}

async function csrfToken(agent) {
  const res = await agent.get('/api/auth/csrf-token');
  return res.body.csrfToken;
}

async function adminPost(agent, body) {
  const token = await csrfToken(agent);
  return agent.post('/api/admin/resources').set('x-csrf-token', token).send(body);
}

async function adminPatch(agent, resourceId, body) {
  const token = await csrfToken(agent);
  return agent.patch(`/api/admin/resources/${resourceId}`).set('x-csrf-token', token).send(body);
}

async function adminDelete(agent, resourceId) {
  const token = await csrfToken(agent);
  return agent.delete(`/api/admin/resources/${resourceId}`).set('x-csrf-token', token);
}

async function createViaApi(agent, overrides = {}) {
  const res = await adminPost(agent, resourceFixture(overrides));
  expect(res.status).toBe(201);
  return res.body.resource;
}

describe('public resource endpoints', () => {
  it('lists only published resources in sortOrder order without authentication', async () => {
    await Resource.create([
      resourceFixture({ slug: 'third', sortOrder: 2, isPublished: true }),
      resourceFixture({ slug: 'first', sortOrder: 0, isPublished: true }),
      resourceFixture({ slug: 'second', sortOrder: 1, isPublished: true }),
      resourceFixture({ slug: 'draft', sortOrder: 0, isPublished: false }),
    ]);

    const res = await request(app).get('/api/resources');

    expect(res.status).toBe(200);
    expect(res.body.resources.map((resource) => resource.slug)).toEqual([
      'first',
      'second',
      'third',
    ]);
    expect(res.body.resources.some((resource) => resource.slug === 'draft')).toBe(false);
  });

  it('filters the public list by category', async () => {
    await Resource.create([
      resourceFixture({ slug: 'faq-one', category: 'faq', isPublished: true }),
      resourceFixture({ slug: 'awareness-one', category: 'awareness', isPublished: true }),
      resourceFixture({ slug: 'draft-faq', category: 'faq', isPublished: false }),
    ]);

    const res = await request(app).get('/api/resources?category=faq');

    expect(res.status).toBe(200);
    expect(res.body.resources).toHaveLength(1);
    expect(res.body.resources[0]).toMatchObject({ slug: 'faq-one', category: 'faq' });
  });

  it('returns a published resource by slug without authentication', async () => {
    await Resource.create(resourceFixture({ isPublished: true }));

    const res = await request(app).get('/api/resources/understanding-donation');

    expect(res.status).toBe(200);
    expect(res.body.resource).toMatchObject({
      slug: 'understanding-donation',
      title: BASE_RESOURCE.title,
      category: 'awareness',
    });
  });

  it('returns 404 RESOURCE_NOT_FOUND for a draft and for an unknown slug', async () => {
    await Resource.create(resourceFixture({ slug: 'still-a-draft', isPublished: false }));

    const draft = await request(app).get('/api/resources/still-a-draft');
    const unknown = await request(app).get('/api/resources/does-not-exist');

    for (const res of [draft, unknown]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    }
  });
});

describe('admin resource guards', () => {
  it('rejects unauthenticated requests with 401 on every admin route', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const body = resourceFixture();

    const responses = [
      await request(app).get('/api/admin/resources'),
      await request(app).post('/api/admin/resources').send(body),
      await request(app).patch(`/api/admin/resources/${id}`).send({ title: 'Renamed' }),
      await request(app).delete(`/api/admin/resources/${id}`),
    ];

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('rejects a normal user with 403 FORBIDDEN on every admin route', async () => {
    const agent = await registeredUser();
    const created = await createViaApi((await adminAgent('seed')).agent);

    const responses = [
      await agent.get('/api/admin/resources'),
      await adminPost(agent, resourceFixture({ slug: 'user-attempt' })),
      await adminPatch(agent, created._id, { title: 'Renamed by a normal user' }),
      await adminDelete(agent, created._id),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await Resource.findById(created._id);
    expect(stored).not.toBeNull();
  });

  it('rejects admin mutations without a valid CSRF token', async () => {
    const { agent } = await adminAgent();
    const created = await createViaApi(agent);

    const missing = await agent.post('/api/admin/resources').send(resourceFixture({
      slug: 'no-token',
    }));

    const token = await csrfToken(agent);
    const mismatched = await agent
      .patch(`/api/admin/resources/${created._id}`)
      .set('x-csrf-token', `${token}-tampered`)
      .send({ title: 'Should not apply' });

    const deleteWithoutToken = await agent.delete(`/api/admin/resources/${created._id}`);

    for (const res of [missing, mismatched, deleteWithoutToken]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_INVALID');
    }

    const stored = await Resource.findById(created._id);
    expect(stored.title).toBe(BASE_RESOURCE.title);
  });
});

describe('POST /api/admin/resources', () => {
  it('creates a published-or-draft resource and stamps updatedBy', async () => {
    const { agent, user } = await adminAgent();

    const res = await adminPost(agent, resourceFixture({ externalUrl: '', sortOrder: 4 }));

    expect(res.status).toBe(201);
    expect(res.body.resource).toMatchObject({
      title: BASE_RESOURCE.title,
      slug: BASE_RESOURCE.slug,
      summary: BASE_RESOURCE.summary,
      body: BASE_RESOURCE.body,
      category: 'awareness',
      externalUrl: '',
      isPublished: false,
      sortOrder: 4,
    });
    expect(res.body.resource.updatedBy).toBe(String(user._id));

    const stored = await Resource.findById(res.body.resource._id);
    expect(stored).not.toBeNull();
    expect(String(stored.updatedBy)).toBe(String(user._id));
  });

  it('rejects a duplicate slug with 409 SLUG_EXISTS', async () => {
    const { agent } = await adminAgent();
    await createViaApi(agent);

    const res = await adminPost(agent, resourceFixture({ title: 'Another title' }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLUG_EXISTS');
    expect(await Resource.countDocuments({})).toBe(1);
  });

  it('rejects http and javascript external URLs but accepts https or empty', async () => {
    const { agent } = await adminAgent();

    const http = await adminPost(
      agent,
      resourceFixture({ slug: 'http-link', category: 'official_link', externalUrl: 'http://example.com/page' })
    );
    const script = await adminPost(
      agent,
      resourceFixture({
        slug: 'script-link',
        category: 'official_link',
        externalUrl: 'javascript:alert(1)',
      })
    );

    for (const res of [http, script]) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.externalUrl).toMatch(/https:\/\//);
    }

    const secure = await adminPost(
      agent,
      resourceFixture({
        slug: 'https-link',
        category: 'official_link',
        externalUrl: 'https://example.com/page',
      })
    );
    const empty = await adminPost(agent, resourceFixture({ slug: 'empty-link', externalUrl: '' }));

    expect(secure.status).toBe(201);
    expect(secure.body.resource.externalUrl).toBe('https://example.com/page');
    expect(empty.status).toBe(201);
    expect(empty.body.resource.externalUrl).toBe('');
  });

  it('strips script and HTML tags from the body', async () => {
    const { agent } = await adminAgent();

    const res = await adminPost(
      agent,
      resourceFixture({
        slug: 'sanitised-body',
        body: '<script>alert("xss")</script>Hello <b>world</b><img src="x" onerror="alert(1)">',
      })
    );

    expect(res.status).toBe(201);
    expect(res.body.resource.body).toBe('Hello world');

    const stored = await Resource.findById(res.body.resource._id);
    expect(stored.body).not.toMatch(/<script|<b>|<img|onerror/i);
  });

  it('rejects a body that is empty once markup is removed', async () => {
    const { agent } = await adminAgent();

    const res = await adminPost(
      agent,
      resourceFixture({ slug: 'markup-only', body: '<script>alert("xss")</script>' })
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.body).toMatch(/unsafe markup/);
    expect(await Resource.countDocuments({})).toBe(0);
  });
});

describe('GET /api/admin/resources', () => {
  it('returns drafts and published resources with a populated updatedBy', async () => {
    const { agent, user } = await adminAgent();

    await createViaApi(agent, { slug: 'draft-one', sortOrder: 1, isPublished: false });
    await createViaApi(agent, { slug: 'published-one', sortOrder: 0, isPublished: true });

    const res = await agent.get('/api/admin/resources');

    expect(res.status).toBe(200);
    expect(res.body.resources.map((resource) => resource.slug)).toEqual([
      'published-one',
      'draft-one',
    ]);
    expect(res.body.resources[0].updatedBy).toMatchObject({
      _id: String(user._id),
      name: 'Site Admin',
      email: 'admin.admin@example.com',
    });
    expect(res.body.resources[0].updatedBy.passwordHash).toBeUndefined();
  });

  it('filters by category and isPublished', async () => {
    const { agent } = await adminAgent();

    await createViaApi(agent, {
      slug: 'faq-draft',
      category: 'faq',
      isPublished: false,
      sortOrder: 3,
    });
    await createViaApi(agent, {
      slug: 'faq-published',
      category: 'faq',
      isPublished: true,
      sortOrder: 1,
    });
    await createViaApi(agent, {
      slug: 'link-published',
      category: 'official_link',
      externalUrl: 'https://example.com',
      isPublished: true,
      sortOrder: 2,
    });

    const drafts = await agent.get('/api/admin/resources?isPublished=false');
    expect(drafts.status).toBe(200);
    expect(drafts.body.resources.map((resource) => resource.slug)).toEqual(['faq-draft']);

    const published = await agent.get('/api/admin/resources?isPublished=true');
    expect(published.body.resources.map((resource) => resource.slug)).toEqual([
      'faq-published',
      'link-published',
    ]);

    const faq = await agent.get('/api/admin/resources?category=faq');
    expect(faq.body.resources.map((resource) => resource.slug)).toEqual([
      'faq-published',
      'faq-draft',
    ]);
  });
});

describe('PATCH /api/admin/resources/:id', () => {
  it('updates fields, stamps updatedBy and publishes a draft', async () => {
    const { agent, user } = await adminAgent();
    const created = await createViaApi(agent, { slug: 'draft-to-publish', isPublished: false });

    const before = await request(app).get('/api/resources/draft-to-publish');
    expect(before.status).toBe(404);

    const res = await adminPatch(agent, created._id, {
      title: 'Published Title',
      summary: 'Updated summary.',
      isPublished: true,
      sortOrder: 3,
    });

    expect(res.status).toBe(200);
    expect(res.body.resource).toMatchObject({
      title: 'Published Title',
      summary: 'Updated summary.',
      isPublished: true,
      sortOrder: 3,
      slug: 'draft-to-publish',
    });
    expect(res.body.resource.updatedBy).toBe(String(user._id));

    const after = await request(app).get('/api/resources/draft-to-publish');
    expect(after.status).toBe(200);
    expect(after.body.resource.title).toBe('Published Title');
  });

  it('rejects a duplicate slug with 409 SLUG_EXISTS', async () => {
    const { agent } = await adminAgent();
    await createViaApi(agent, { slug: 'taken-slug' });
    const second = await createViaApi(agent, { slug: 'free-slug' });

    const res = await adminPatch(agent, second._id, { slug: 'taken-slug' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLUG_EXISTS');

    const stored = await Resource.findById(second._id);
    expect(stored.slug).toBe('free-slug');
  });

  it('returns 404 for invalid and unknown ObjectIds', async () => {
    const { agent } = await adminAgent();

    const invalid = await adminPatch(agent, 'not-an-object-id', { title: 'Renamed' });
    const unknown = await adminPatch(agent, new mongoose.Types.ObjectId().toString(), {
      title: 'Renamed',
    });

    for (const res of [invalid, unknown]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    }
  });
});

describe('DELETE /api/admin/resources/:id', () => {
  it('deletes a resource, then returns 404 on repeat and unknown ids', async () => {
    const { agent } = await adminAgent();
    const created = await createViaApi(agent, { slug: 'deletable' });

    const res = await adminDelete(agent, created._id);

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
    expect(String(res.body.resourceId)).toBe(String(created._id));
    expect(await Resource.findById(created._id)).toBeNull();

    const repeat = await adminDelete(agent, created._id);
    const invalid = await adminDelete(agent, 'not-an-object-id');
    const unknown = await adminDelete(agent, new mongoose.Types.ObjectId().toString());

    for (const response of [repeat, invalid, unknown]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('RESOURCE_NOT_FOUND');
    }
  });
});
