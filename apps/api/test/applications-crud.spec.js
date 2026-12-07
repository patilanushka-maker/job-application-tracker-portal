require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const {
  ApplicationsController,
} = require('../dist/modules/applications/applications.controller');
const {
  ApplicationsService,
} = require('../dist/modules/applications/applications.service');
const { JwtAuthGuard } = require('../dist/modules/auth/guards/jwt-auth.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { createGlobalValidationPipe } = require('../dist/main');

const USER_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const APP_A_ID = '11111111-1111-4111-8111-111111111111';
const APP_B_ID = '22222222-2222-4222-8222-222222222222';
const MISSING_APP_ID = '99999999-9999-4999-8999-999999999999';

async function createCrudTestApp(mockPrisma) {
  const testSecret = crypto.randomBytes(32).toString('hex');

  class ApplicationsCrudTestModule {}
  Module({
    imports: [
      JwtModule.register({
        secret: testSecret,
        signOptions: { expiresIn: '1d' },
      }),
    ],
    controllers: [ApplicationsController],
    providers: [
      ApplicationsService,
      JwtAuthGuard,
      { provide: PrismaService, useValue: mockPrisma },
    ],
  })(ApplicationsCrudTestModule);

  const app = await NestFactory.create(ApplicationsCrudTestModule, {
    logger: false,
  });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const jwtService = app.get(JwtService);
  return { app, url, jwtService };
}

function createInMemoryStore() {
  const now = new Date('2026-12-07T12:00:00.000Z');
  return [
    {
      id: APP_A_ID,
      userId: USER_A_ID,
      companyName: 'Google',
      jobTitle: 'SWE Intern',
      location: 'Bengaluru',
      workMode: 'HYBRID',
      jobUrl: 'https://careers.google.com/jobs/1',
      salaryRange: '30 LPA',
      status: 'APPLIED',
      appliedDate: new Date('2026-12-01T00:00:00.000Z'),
      notes: 'Initial note',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: APP_B_ID,
      userId: USER_B_ID,
      companyName: 'Private Corp',
      jobTitle: 'Staff Engineer',
      location: 'Remote',
      workMode: 'REMOTE',
      jobUrl: null,
      salaryRange: null,
      status: 'OFFER',
      appliedDate: null,
      notes: 'User B confidential',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

describe('GET, PATCH, DELETE /api/applications/:id — Authentication', () => {
  it('returns HTTP 401 for unauthenticated GET, PATCH, and DELETE requests', async () => {
    const mockPrisma = { jobApplication: {} };
    const { app, url } = await createCrudTestApp(mockPrisma);

    try {
      const getRes = await fetch(`${url}/api/applications/${APP_A_ID}`);
      assert.equal(getRes.status, 401);

      const patchRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'TECH' }),
      });
      assert.equal(patchRes.status, 401);

      const deleteRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'DELETE',
      });
      assert.equal(deleteRes.status, 401);
    } finally {
      await app.close();
    }
  });
});

describe('GET /api/applications/:id — Get One (Mocked PrismaService)', () => {
  it('returns HTTP 200 for owned application, identical 404 for nonexistent and other-user applications, and 400 for invalid UUID', async () => {
    const records = createInMemoryStore();
    const capturedQueries = [];

    const mockPrisma = {
      jobApplication: {
        findFirst: async (query) => {
          capturedQueries.push(query);
          return (
            records.find(
              (r) => r.id === query.where.id && r.userId === query.where.userId,
            ) ?? null
          );
        },
      },
    };

    const { app, url, jwtService } = await createCrudTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      // Owned application -> 200
      const okRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      const okBody = await okRes.json();
      assert.equal(okRes.status, 200);
      assert.equal(okBody.application.id, APP_A_ID);
      assert.equal(okBody.application.userId, USER_A_ID);
      assert.deepEqual(capturedQueries[0], {
        where: { id: APP_A_ID, userId: USER_A_ID },
      });

      // Nonexistent application -> 404
      const missingRes = await fetch(
        `${url}/api/applications/${MISSING_APP_ID}`,
        { headers: { Authorization: `Bearer ${tokenA}` } },
      );
      const missingBody = await missingRes.json();
      assert.equal(missingRes.status, 404);
      assert.equal(missingBody.message, 'Application not found');

      // Another user's application -> identical 404
      const otherRes = await fetch(`${url}/api/applications/${APP_B_ID}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      const otherBody = await otherRes.json();
      assert.equal(otherRes.status, 404);
      assert.deepEqual(otherBody, missingBody);

      // Invalid UUID -> 400
      const badIdRes = await fetch(`${url}/api/applications/not-a-uuid`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(badIdRes.status, 400);
    } finally {
      await app.close();
    }
  });
});

describe('PATCH /api/applications/:id — Update (Mocked PrismaService)', () => {
  it('updates only supplied fields on owned application and converts appliedDate to Date', async () => {
    const records = createInMemoryStore();
    let capturedUpdateData = null;

    const mockPrisma = {
      jobApplication: {
        findFirst: async ({ where }) =>
          records.find((r) => r.id === where.id && r.userId === where.userId) ??
          null,
        update: async ({ where, data }) => {
          capturedUpdateData = data;
          const idx = records.findIndex((r) => r.id === where.id);
          records[idx] = { ...records[idx], ...data, updatedAt: new Date() };
          return records[idx];
        },
      },
    };

    const { app, url, jwtService } = await createCrudTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({
          status: 'TECH',
          appliedDate: '2026-12-05T08:00:00.000Z',
        }),
      });

      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.application.status, 'TECH');
      assert.equal(body.application.companyName, 'Google'); // untouched
      assert.deepEqual(Object.keys(capturedUpdateData).sort(), [
        'appliedDate',
        'status',
      ]);
      assert.ok(capturedUpdateData.appliedDate instanceof Date);
      assert.equal(
        capturedUpdateData.appliedDate.toISOString(),
        '2026-12-05T08:00:00.000Z',
      );
    } finally {
      await app.close();
    }
  });

  it('rejects empty body, invalid status/workMode, client userId/system fields, and invalid UUID with HTTP 400', async () => {
    const mockPrisma = {
      jobApplication: {
        findFirst: async () => {
          throw new Error('Should not hit DB on invalid PATCH');
        },
        update: async () => {
          throw new Error('Should not hit DB on invalid PATCH');
        },
      },
    };

    const { app, url, jwtService } = await createCrudTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    const invalidBodies = [
      { label: 'empty body {}', body: {} },
      { label: 'invalid status', body: { status: 'INTERVIEWING' } },
      { label: 'invalid workMode', body: { workMode: 'WFH' } },
      { label: 'client userId', body: { status: 'OA', userId: USER_B_ID } },
      { label: 'system id', body: { status: 'OA', id: APP_B_ID } },
      {
        label: 'system createdAt',
        body: { status: 'OA', createdAt: '2026-01-01T00:00:00.000Z' },
      },
      {
        label: 'system updatedAt',
        body: { status: 'OA', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    ];

    try {
      for (const { label, body } of invalidBodies) {
        const res = await fetch(`${url}/api/applications/${APP_A_ID}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenA}`,
          },
          body: JSON.stringify(body),
        });
        assert.equal(
          res.status,
          400,
          `Expected HTTP 400 for ${label}, got ${res.status}`,
        );
      }

      const badIdRes = await fetch(`${url}/api/applications/invalid-uuid`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ status: 'OA' }),
      });
      assert.equal(badIdRes.status, 400);
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 404 when patching nonexistent or another user application, and sanitized 500 on DB error', async () => {
    const records = createInMemoryStore();
    let shouldFail = false;

    const mockPrisma = {
      jobApplication: {
        findFirst: async ({ where }) => {
          if (shouldFail) {
            throw new Error(
              'FATAL: postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
            );
          }
          return (
            records.find(
              (r) => r.id === where.id && r.userId === where.userId,
            ) ?? null
          );
        },
        update: async () => {
          throw new Error('Should not update unowned or missing record');
        },
      },
    };

    const { app, url, jwtService } = await createCrudTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const missingRes = await fetch(
        `${url}/api/applications/${MISSING_APP_ID}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenA}`,
          },
          body: JSON.stringify({ status: 'OFFER' }),
        },
      );
      assert.equal(missingRes.status, 404);

      const otherRes = await fetch(`${url}/api/applications/${APP_B_ID}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ status: 'OFFER' }),
      });
      assert.equal(otherRes.status, 404);

      shouldFail = true;
      const errRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ status: 'OFFER' }),
      });
      const rawText = await errRes.text();
      assert.equal(errRes.status, 500);
      assert.ok(!rawText.includes('postgresql://'));
      assert.ok(!rawText.includes('super_secret_pw'));
      assert.ok(!rawText.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});

describe('DELETE /api/applications/:id — Delete (Mocked PrismaService)', () => {
  it('deletes owned application atomically with id+userId, returns 404 for nonexistent/other-user, 400 for invalid UUID, and sanitized 500 on DB error', async () => {
    const records = createInMemoryStore();
    const capturedDeleteQueries = [];
    let shouldFail = false;

    const mockPrisma = {
      jobApplication: {
        deleteMany: async (query) => {
          if (shouldFail) {
            throw new Error(
              'FATAL: postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
            );
          }
          capturedDeleteQueries.push(query);
          const before = records.length;
          for (let i = records.length - 1; i >= 0; i--) {
            if (
              records[i].id === query.where.id &&
              records[i].userId === query.where.userId
            ) {
              records.splice(i, 1);
            }
          }
          return { count: before - records.length };
        },
      },
    };

    const { app, url, jwtService } = await createCrudTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      // Another user's application -> 404 and record remains intact
      const otherRes = await fetch(`${url}/api/applications/${APP_B_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(otherRes.status, 404);
      assert.deepEqual(capturedDeleteQueries[0], {
        where: { id: APP_B_ID, userId: USER_A_ID },
      });
      assert.equal(records.some((r) => r.id === APP_B_ID), true);

      // Nonexistent application -> 404
      const missingRes = await fetch(
        `${url}/api/applications/${MISSING_APP_ID}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${tokenA}` },
        },
      );
      assert.equal(missingRes.status, 404);

      // Owned application -> 200 { deleted: true, id }
      const okRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      const okBody = await okRes.json();
      assert.equal(okRes.status, 200);
      assert.deepEqual(okBody, { deleted: true, id: APP_A_ID });
      assert.deepEqual(capturedDeleteQueries[2], {
        where: { id: APP_A_ID, userId: USER_A_ID },
      });
      assert.equal(records.some((r) => r.id === APP_A_ID), false);

      // Invalid UUID -> 400
      const badIdRes = await fetch(`${url}/api/applications/not-a-uuid`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(badIdRes.status, 400);

      // Unexpected DB error -> sanitized 500
      shouldFail = true;
      const errRes = await fetch(`${url}/api/applications/${APP_A_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      const rawText = await errRes.text();
      assert.equal(errRes.status, 500);
      assert.ok(!rawText.includes('postgresql://'));
      assert.ok(!rawText.includes('super_secret_pw'));
      assert.ok(!rawText.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});
