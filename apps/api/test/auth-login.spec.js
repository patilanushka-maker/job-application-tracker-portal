require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const bcrypt = require('bcryptjs');
const { AuthController } = require('../dist/modules/auth/auth.controller');
const { AuthService } = require('../dist/modules/auth/auth.service');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { createGlobalValidationPipe } = require('../dist/main');

async function createLoginTestApp(mockPrisma) {
  const testSecret = crypto.randomBytes(32).toString('hex');

  class AuthLoginTestModule {}
  Module({
    imports: [
      JwtModule.register({
        secret: testSecret,
        signOptions: { expiresIn: '1d' },
      }),
    ],
    controllers: [AuthController],
    providers: [
      AuthService,
      { provide: PrismaService, useValue: mockPrisma },
    ],
  })(AuthLoginTestModule);

  const app = await NestFactory.create(AuthLoginTestModule, { logger: false });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const jwtService = app.get(JwtService);
  return { app, url, jwtService, testSecret };
}

describe('POST /api/auth/login (Mocked PrismaService)', () => {
  it('logs in with normalized email and valid bcrypt password, omits passwordHash, and returns HTTP 200 + valid JWT', async () => {
    const mockUserId = '22222222-2222-4222-8222-222222222222';
    const createdAt = new Date('2026-12-07T10:00:00.000Z');
    const plainPassword = 'CorrectPassword123!';
    const passwordHash = await bcrypt.hash(plainPassword, 10);
    let queriedEmail = null;

    const mockPrisma = {
      user: {
        findUnique: async ({ where }) => {
          queriedEmail = where.email;
          return {
            id: mockUserId,
            email: 'student.user@example.com',
            fullName: 'Anushka Sharma',
            createdAt,
            passwordHash,
          };
        },
      },
    };

    const { app, url, jwtService, testSecret } = await createLoginTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '  Student.User@Example.COM  ',
          password: plainPassword,
        }),
      });

      const rawText = await res.text();
      const body = JSON.parse(rawText);

      assert.equal(res.status, 200);
      assert.equal(queriedEmail, 'student.user@example.com');
      assert.deepEqual(body.user, {
        id: mockUserId,
        email: 'student.user@example.com',
        fullName: 'Anushka Sharma',
        createdAt: createdAt.toISOString(),
      });
      assert.equal(typeof body.accessToken, 'string');
      assert.ok(body.accessToken.length > 20);

      // Never returns passwordHash or submitted password
      assert.equal(body.user.passwordHash, undefined);
      assert.equal(body.user.password, undefined);
      assert.ok(!rawText.includes('passwordHash'));
      assert.ok(!rawText.includes(passwordHash));
      assert.ok(!rawText.includes(plainPassword));

      // JWT verifies cleanly
      const payload = await jwtService.verifyAsync(body.accessToken, { secret: testSecret });
      assert.equal(payload.sub, mockUserId);
      assert.equal(payload.email, 'student.user@example.com');
    } finally {
      await app.close();
    }
  });

  it('returns identical generic HTTP 401 error for nonexistent email and incorrect password', async () => {
    const passwordHash = await bcrypt.hash('CorrectPassword123!', 10);

    const mockPrisma = {
      user: {
        findUnique: async ({ where }) => {
          if (where.email === 'exists@example.com') {
            return {
              id: '33333333-3333-4333-8333-333333333333',
              email: 'exists@example.com',
              fullName: 'Existing User',
              createdAt: new Date('2026-12-07T10:00:00.000Z'),
              passwordHash,
            };
          }
          return null;
        },
      },
    };

    const { app, url } = await createLoginTestApp(mockPrisma);

    try {
      const missingRes = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nonexistent@example.com',
          password: 'AnyPassword123!',
        }),
      });
      const missingBody = await missingRes.json();

      const wrongPwRes = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'exists@example.com',
          password: 'WrongPassword123!',
        }),
      });
      const wrongPwBody = await wrongPwRes.json();

      assert.equal(missingRes.status, 401);
      assert.equal(wrongPwRes.status, 401);
      assert.equal(missingBody.message, 'Invalid email or password');
      assert.equal(wrongPwBody.message, 'Invalid email or password');
      assert.deepEqual(missingBody, wrongPwBody);
    } finally {
      await app.close();
    }
  });

  it('rejects invalid email, empty password, >72 UTF-8 byte password, and unexpected fields with HTTP 400', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => {
          throw new Error('Should not query DB on invalid input');
        },
      },
    };

    const { app, url } = await createLoginTestApp(mockPrisma);

    const invalidPayloads = [
      {
        label: 'invalid email',
        payload: { email: 'not-an-email', password: 'Password123!' },
      },
      {
        label: 'empty password',
        payload: { email: 'user@example.com', password: '' },
      },
      {
        label: 'missing password',
        payload: { email: 'user@example.com' },
      },
      {
        label: 'password >72 ASCII bytes',
        payload: { email: 'user@example.com', password: 'a'.repeat(73) },
      },
      {
        label: 'password >72 UTF-8 bytes (multi-byte characters)',
        payload: { email: 'user@example.com', password: '😀'.repeat(19) },
      },
      {
        label: 'unexpected extra field',
        payload: { email: 'user@example.com', password: 'Password123!', isAdmin: true },
      },
    ];

    try {
      for (const { label, payload } of invalidPayloads) {
        const res = await fetch(`${url}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400, `Expected HTTP 400 for ${label}, got ${res.status}`);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose sensitive database error details on unexpected DB failure', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => {
          throw new Error(
            'FATAL: connection error for postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
          );
        },
      },
    };

    const { app, url } = await createLoginTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'user@example.com',
          password: 'Password123!',
        }),
      });

      const rawText = await res.text();
      assert.equal(res.status, 500);
      assert.ok(!rawText.includes('postgresql://'));
      assert.ok(!rawText.includes('super_secret_pw'));
      assert.ok(!rawText.includes('secret_user'));
      assert.ok(!rawText.includes('FATAL'));
    } finally {
      await app.close();
    }
  });
});
