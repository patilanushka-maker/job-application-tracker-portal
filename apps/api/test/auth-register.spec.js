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

async function createRegisterTestApp(mockPrisma) {
  const testSecret = crypto.randomBytes(32).toString('hex');

  class AuthRegisterTestModule {}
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
  })(AuthRegisterTestModule);

  const app = await NestFactory.create(AuthRegisterTestModule, { logger: false });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const jwtService = app.get(JwtService);
  return { app, url, jwtService, testSecret };
}

describe('POST /api/auth/register (Mocked PrismaService)', () => {
  it('registers a user, normalizes email, hashes password with bcrypt (12 rounds), omits passwordHash, and returns a valid JWT', async () => {
    let savedUserData = null;
    const createdAt = new Date('2026-12-07T10:00:00.000Z');
    const mockUserId = '11111111-1111-4111-8111-111111111111';

    const mockPrisma = {
      user: {
        findUnique: async () => null,
        create: async ({ data }) => {
          savedUserData = data;
          return {
            id: mockUserId,
            email: data.email,
            fullName: data.fullName,
            createdAt,
          };
        },
      },
    };

    const { app, url, jwtService, testSecret } = await createRegisterTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: '  Anushka Sharma  ',
          email: '  Student.User@Example.COM  ',
          password: 'StrongPassword123!',
        }),
      });

      const rawText = await res.text();
      const body = JSON.parse(rawText);

      assert.equal(res.status, 201);
      assert.equal(body.user.id, mockUserId);
      assert.equal(body.user.email, 'student.user@example.com');
      assert.equal(body.user.fullName, 'Anushka Sharma');
      assert.equal(body.user.createdAt, createdAt.toISOString());
      assert.equal(typeof body.accessToken, 'string');
      assert.ok(body.accessToken.length > 20);

      // Response never includes password or passwordHash
      assert.equal(body.user.passwordHash, undefined);
      assert.equal(body.user.password, undefined);
      assert.ok(!rawText.includes('passwordHash'));
      assert.ok(!rawText.includes('StrongPassword123!'));

      // Stored password is hashed (not plain text) with 12 bcrypt rounds
      assert.ok(savedUserData !== null);
      assert.equal(savedUserData.email, 'student.user@example.com');
      assert.notEqual(savedUserData.passwordHash, 'StrongPassword123!');
      assert.match(savedUserData.passwordHash, /^\$2[aby]\$12\$/);
      const matches = await bcrypt.compare('StrongPassword123!', savedUserData.passwordHash);
      assert.equal(matches, true);

      // JWT verifies cleanly and contains sub + normalized email
      const payload = await jwtService.verifyAsync(body.accessToken, { secret: testSecret });
      assert.equal(payload.sub, mockUserId);
      assert.equal(payload.email, 'student.user@example.com');
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 409 when email already exists (findUnique check)', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => ({ id: 'existing-id' }),
        create: async () => {
          throw new Error('Should not be called');
        },
      },
    };

    const { app, url } = await createRegisterTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Existing User',
          email: 'existing@example.com',
          password: 'StrongPassword123!',
        }),
      });

      const body = await res.json();
      assert.equal(res.status, 409);
      assert.match(body.message, /already registered/i);
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 409 when Prisma throws unique constraint error P2002', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => null,
        create: async () => {
          const err = new Error('Unique constraint failed');
          err.code = 'P2002';
          throw err;
        },
      },
    };

    const { app, url } = await createRegisterTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Race User',
          email: 'race@example.com',
          password: 'StrongPassword123!',
        }),
      });

      const body = await res.json();
      assert.equal(res.status, 409);
      assert.match(body.message, /already registered/i);
    } finally {
      await app.close();
    }
  });

  it('rejects invalid email, short password, >72 UTF-8 byte password, missing fullName, and unexpected fields with HTTP 400', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => null,
        create: async () => {
          throw new Error('Should not reach DB on invalid input');
        },
      },
    };

    const { app, url } = await createRegisterTestApp(mockPrisma);

    const invalidPayloads = [
      {
        label: 'invalid email',
        payload: { fullName: 'Test User', email: 'not-an-email', password: 'Password123!' },
      },
      {
        label: 'short password (<8 chars)',
        payload: { fullName: 'Test User', email: 'a@example.com', password: 'short' },
      },
      {
        label: 'password >72 ASCII bytes',
        payload: { fullName: 'Test User', email: 'b@example.com', password: 'a'.repeat(73) },
      },
      {
        label: 'password >72 UTF-8 bytes (multi-byte characters)',
        payload: { fullName: 'Test User', email: 'c@example.com', password: '😀'.repeat(19) }, // 19 chars, 76 UTF-8 bytes
      },
      {
        label: 'missing fullName',
        payload: { email: 'd@example.com', password: 'Password123!' },
      },
      {
        label: 'whitespace-only fullName',
        payload: { fullName: '   ', email: 'e@example.com', password: 'Password123!' },
      },
      {
        label: 'unexpected extra field',
        payload: {
          fullName: 'Test User',
          email: 'f@example.com',
          password: 'Password123!',
          role: 'ADMIN',
        },
      },
    ];

    try {
      for (const { label, payload } of invalidPayloads) {
        const res = await fetch(`${url}/api/auth/register`, {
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
        findUnique: async () => null,
        create: async () => {
          throw new Error(
            'FATAL: connection error for postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
          );
        },
      },
    };

    const { app, url } = await createRegisterTestApp(mockPrisma);

    try {
      const res = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Test User',
          email: 'dbfail@example.com',
          password: 'StrongPassword123!',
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
