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

async function createApplicationsTestApp(mockPrisma) {
  const testSecret = crypto.randomBytes(32).toString('hex');

  class ApplicationsTestModule {}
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
  })(ApplicationsTestModule);

  const app = await NestFactory.create(ApplicationsTestModule, {
    logger: false,
  });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const jwtService = app.get(JwtService);
  return { app, url, jwtService };
}

describe('POST & GET /api/applications — Authentication', () => {
  it('returns HTTP 401 for unauthenticated POST and GET requests', async () => {
    const mockPrisma = {
      jobApplication: {
        create: async () => {
          throw new Error('Should not hit DB');
        },
        findMany: async () => {
          throw new Error('Should not hit DB');
        },
      },
    };

    const { app, url } = await createApplicationsTestApp(mockPrisma);

    try {
      const postRes = await fetch(`${url}/api/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName: 'Acme', jobTitle: 'Engineer' }),
      });
      assert.equal(postRes.status, 401);

      const getRes = await fetch(`${url}/api/applications`);
      assert.equal(getRes.status, 401);
    } finally {
      await app.close();
    }
  });
});

describe('POST /api/applications — Create (Mocked PrismaService)', () => {
  it('creates an application with JWT userId, converts appliedDate to Date, and returns HTTP 201', async () => {
    let capturedData = null;
    const now = new Date('2026-12-07T12:00:00.000Z');
    const appId = '11111111-1111-4111-8111-111111111111';

    const mockPrisma = {
      jobApplication: {
        create: async ({ data }) => {
          capturedData = data;
          return {
            id: appId,
            userId: data.userId,
            companyName: data.companyName,
            jobTitle: data.jobTitle,
            location: data.location ?? null,
            workMode: data.workMode ?? null,
            jobUrl: data.jobUrl ?? null,
            salaryRange: data.salaryRange ?? null,
            status: data.status ?? 'SAVED',
            appliedDate: data.appliedDate ?? null,
            notes: data.notes ?? null,
            createdAt: now,
            updatedAt: now,
          };
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyName: '  Google  ',
          jobTitle: '  Software Engineer  ',
          location: '  Bengaluru  ',
          workMode: 'HYBRID',
          jobUrl: 'https://careers.google.com/jobs/1',
          salaryRange: '30 LPA',
          status: 'APPLIED',
          appliedDate: '2026-12-07T09:30:00.000Z',
          notes: 'Applied via referral',
        }),
      });

      const body = await res.json();
      assert.equal(res.status, 201);
      assert.equal(body.application.id, appId);
      assert.equal(body.application.userId, USER_A_ID);
      assert.equal(body.application.companyName, 'Google');
      assert.equal(body.application.jobTitle, 'Software Engineer');
      assert.equal(body.application.status, 'APPLIED');

      // Verify exact Prisma input: JWT userId & appliedDate converted to Date
      assert.equal(capturedData.userId, USER_A_ID);
      assert.ok(capturedData.appliedDate instanceof Date);
      assert.equal(
        capturedData.appliedDate.toISOString(),
        '2026-12-07T09:30:00.000Z',
      );
    } finally {
      await app.close();
    }
  });

  it('omits undefined optional fields and lets Prisma apply its default status (SAVED)', async () => {
    let capturedData = null;
    const now = new Date('2026-12-07T12:00:00.000Z');

    const mockPrisma = {
      jobApplication: {
        create: async ({ data }) => {
          capturedData = data;
          return {
            id: '22222222-2222-4222-8222-222222222222',
            userId: data.userId,
            companyName: data.companyName,
            jobTitle: data.jobTitle,
            location: null,
            workMode: null,
            jobUrl: null,
            salaryRange: null,
            status: 'SAVED',
            appliedDate: null,
            notes: null,
            createdAt: now,
            updatedAt: now,
          };
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyName: 'Stripe',
          jobTitle: 'Backend Intern',
        }),
      });

      const body = await res.json();
      assert.equal(res.status, 201);
      assert.equal(body.application.status, 'SAVED');

      // Service must not override status or pass undefined optional keys
      assert.equal('status' in capturedData, false);
      assert.equal('appliedDate' in capturedData, false);
      assert.equal('location' in capturedData, false);
      assert.equal('workMode' in capturedData, false);
      assert.equal('jobUrl' in capturedData, false);
      assert.equal('salaryRange' in capturedData, false);
      assert.equal('notes' in capturedData, false);
    } finally {
      await app.close();
    }
  });

  it('rejects client-supplied userId and invalid payloads with HTTP 400', async () => {
    const mockPrisma = {
      jobApplication: {
        create: async () => {
          throw new Error('Should not hit DB on invalid payload');
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    const invalidPayloads = [
      {
        label: 'client-supplied userId',
        payload: {
          userId: USER_B_ID,
          companyName: 'Acme',
          jobTitle: 'Engineer',
        },
      },
      { label: 'missing companyName', payload: { jobTitle: 'Engineer' } },
      { label: 'missing jobTitle', payload: { companyName: 'Acme' } },
      {
        label: 'invalid status',
        payload: {
          companyName: 'Acme',
          jobTitle: 'Engineer',
          status: 'INTERVIEWING',
        },
      },
      {
        label: 'invalid workMode',
        payload: { companyName: 'Acme', jobTitle: 'Engineer', workMode: 'WFH' },
      },
      {
        label: 'invalid URL',
        payload: {
          companyName: 'Acme',
          jobTitle: 'Engineer',
          jobUrl: 'javascript:alert(1)',
        },
      },
      {
        label: 'invalid appliedDate',
        payload: {
          companyName: 'Acme',
          jobTitle: 'Engineer',
          appliedDate: 'not-a-date',
        },
      },
    ];

    try {
      for (const { label, payload } of invalidPayloads) {
        const res = await fetch(`${url}/api/applications`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        assert.equal(
          res.status,
          400,
          `Expected HTTP 400 for ${label}, got ${res.status}`,
        );
      }
    } finally {
      await app.close();
    }
  });

  it('returns sanitized HTTP 500 on unexpected database errors during create', async () => {
    const mockPrisma = {
      jobApplication: {
        create: async () => {
          throw new Error(
            'FATAL: postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
          );
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ companyName: 'Acme', jobTitle: 'Engineer' }),
      });

      const rawText = await res.text();
      assert.equal(res.status, 500);
      assert.ok(!rawText.includes('postgresql://'));
      assert.ok(!rawText.includes('super_secret_pw'));
      assert.ok(!rawText.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});

describe('GET /api/applications — List & User Isolation (Mocked PrismaService)', () => {
  it('returns only the authenticated user applications sorted by createdAt desc', async () => {
    const allRecords = [
      {
        id: '10000000-0000-4000-8000-000000000001',
        userId: USER_A_ID,
        companyName: 'Older Co',
        jobTitle: 'SWE 1',
        status: 'SAVED',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: '10000000-0000-4000-8000-000000000002',
        userId: USER_A_ID,
        companyName: 'Newer Co',
        jobTitle: 'SWE 2',
        status: 'TECH',
        createdAt: new Date('2026-12-07T10:00:00.000Z'),
        updatedAt: new Date('2026-12-07T10:00:00.000Z'),
      },
      {
        id: '20000000-0000-4000-8000-000000000001',
        userId: USER_B_ID,
        companyName: 'User B Private Co',
        jobTitle: 'Staff Engineer',
        status: 'OFFER',
        createdAt: new Date('2026-12-07T11:00:00.000Z'),
        updatedAt: new Date('2026-12-07T11:00:00.000Z'),
      },
    ];

    const capturedQueries = [];
    const mockPrisma = {
      jobApplication: {
        findMany: async (query) => {
          capturedQueries.push(query);
          const filtered = allRecords.filter(
            (r) => r.userId === query.where.userId,
          );
          if (query.orderBy?.createdAt === 'desc') {
            filtered.sort((a, b) => b.createdAt - a.createdAt);
          }
          return filtered;
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const tokenA = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });
    const tokenB = await jwtService.signAsync({
      sub: USER_B_ID,
      email: 'b@example.com',
    });

    try {
      // User A request
      const resA = await fetch(`${url}/api/applications`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      const bodyA = await resA.json();

      assert.equal(resA.status, 200);
      assert.deepEqual(capturedQueries[0], {
        where: { userId: USER_A_ID },
        orderBy: { createdAt: 'desc' },
      });
      assert.equal(bodyA.applications.length, 2);
      assert.equal(bodyA.applications[0].companyName, 'Newer Co');
      assert.equal(bodyA.applications[1].companyName, 'Older Co');
      assert.ok(
        bodyA.applications.every((item) => item.userId === USER_A_ID),
      );

      // User B request
      const resB = await fetch(`${url}/api/applications`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      const bodyB = await resB.json();

      assert.equal(resB.status, 200);
      assert.deepEqual(capturedQueries[1], {
        where: { userId: USER_B_ID },
        orderBy: { createdAt: 'desc' },
      });
      assert.equal(bodyB.applications.length, 1);
      assert.equal(bodyB.applications[0].companyName, 'User B Private Co');
    } finally {
      await app.close();
    }
  });

  it('returns an empty array when the user has no applications', async () => {
    const mockPrisma = {
      jobApplication: {
        findMany: async () => [],
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'empty@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.deepEqual(body, { applications: [] });
    } finally {
      await app.close();
    }
  });

  it('returns sanitized HTTP 500 on unexpected database errors during list', async () => {
    const mockPrisma = {
      jobApplication: {
        findMany: async () => {
          throw new Error(
            'FATAL: postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
          );
        },
      },
    };

    const { app, url, jwtService } = await createApplicationsTestApp(mockPrisma);
    const token = await jwtService.signAsync({
      sub: USER_A_ID,
      email: 'a@example.com',
    });

    try {
      const res = await fetch(`${url}/api/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const rawText = await res.text();
      assert.equal(res.status, 500);
      assert.ok(!rawText.includes('postgresql://'));
      assert.ok(!rawText.includes('super_secret_pw'));
      assert.ok(!rawText.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});
