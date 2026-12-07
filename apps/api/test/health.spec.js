require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Module, ServiceUnavailableException } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { HealthController } = require('../dist/modules/health/health.controller');
const { HealthService } = require('../dist/modules/health/health.service');
const { PrismaService } = require('../dist/prisma/prisma.service');

describe('HealthService & HealthController (Unit Tests — Mocked DB)', () => {
  it('returns { status: "ok", database: "up" } when database is reachable', async () => {
    const mockPrisma = {
      $queryRaw: async () => [{ '?column?': 1 }],
    };
    const service = new HealthService(mockPrisma);
    const controller = new HealthController(service);

    const result = await controller.check();
    assert.deepEqual(result, { status: 'ok', database: 'up' });
  });

  it('throws HTTP 503 ServiceUnavailableException without exposing sensitive error details when database is unavailable', async () => {
    const sensitiveError = new Error(
      'Connection failed for postgresql://secret_user:super_secret_password@localhost:5432/job_tracker_db (ECONNREFUSED)'
    );
    const mockPrisma = {
      $queryRaw: async () => {
        throw sensitiveError;
      },
    };
    const service = new HealthService(mockPrisma);
    const controller = new HealthController(service);

    await assert.rejects(
      () => controller.check(),
      (err) => {
        assert.ok(err instanceof ServiceUnavailableException);
        assert.equal(err.getStatus(), 503);
        const body = err.getResponse();
        assert.deepEqual(body, { status: 'error', database: 'down' });

        const serialized = JSON.stringify(body);
        assert.ok(!serialized.includes('postgresql://'));
        assert.ok(!serialized.includes('super_secret_password'));
        assert.ok(!serialized.includes('secret_user'));
        assert.ok(!serialized.includes('ECONNREFUSED'));
        return true;
      }
    );
  });
});

describe('GET /health HTTP Status & Response Tests (Mocked PrismaService)', () => {
  async function createTestApp(mockPrisma) {
    class MockHealthTestModule {}
    Module({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    })(MockHealthTestModule);

    const app = await NestFactory.create(MockHealthTestModule, { logger: false });
    app.setGlobalPrefix('api', { exclude: ['health'] });
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    return { app, url };
  }

  it('GET /health returns HTTP 200 and clean JSON when database is reachable', async () => {
    const { app, url } = await createTestApp({
      $queryRaw: async () => [{ '?column?': 1 }],
    });

    try {
      const res = await fetch(`${url}/health`);
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.deepEqual(body, { status: 'ok', database: 'up' });
    } finally {
      await app.close();
    }
  });

  it('GET /health returns HTTP 503 and sanitized JSON when database is unavailable', async () => {
    const { app, url } = await createTestApp({
      $queryRaw: async () => {
        throw new Error(
          'FATAL: password authentication failed for postgresql://secret_user:super_secret_password@localhost:5432/job_tracker_db'
        );
      },
    });

    try {
      const res = await fetch(`${url}/health`);
      const text = await res.text();
      const body = JSON.parse(text);

      assert.equal(res.status, 503);
      assert.deepEqual(body, { status: 'error', database: 'down' });
      assert.ok(!text.includes('postgresql://'));
      assert.ok(!text.includes('super_secret_password'));
      assert.ok(!text.includes('secret_user'));
      assert.ok(!text.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});
