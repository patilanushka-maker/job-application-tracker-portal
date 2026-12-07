require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const { AuthController } = require('../dist/modules/auth/auth.controller');
const { AuthService } = require('../dist/modules/auth/auth.service');
const { JwtAuthGuard } = require('../dist/modules/auth/guards/jwt-auth.guard');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { createGlobalValidationPipe } = require('../dist/main');

async function createGuardTestApp(mockPrisma) {
  const testSecret = crypto.randomBytes(32).toString('hex');

  class AuthGuardTestModule {}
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
      JwtAuthGuard,
      { provide: PrismaService, useValue: mockPrisma },
    ],
  })(AuthGuardTestModule);

  const app = await NestFactory.create(AuthGuardTestModule, { logger: false });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const jwtService = app.get(JwtService);
  return { app, url, jwtService, testSecret };
}

describe('JwtAuthGuard & GET /api/auth/me (Mocked PrismaService)', () => {
  it('returns HTTP 401 when Authorization header is missing or malformed', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => {
          throw new Error('DB should not be queried when token is missing/malformed');
        },
      },
    };

    const { app, url } = await createGuardTestApp(mockPrisma);

    try {
      const noHeaderRes = await fetch(`${url}/api/auth/me`);
      assert.equal(noHeaderRes.status, 401);

      const malformedHeaders = [
        '',
        'Basic dXNlcjpwYXNz',
        'Bearer',
        'Bearer ',
        'Bearer token-one token-two',
        'Token some-token',
      ];

      for (const header of malformedHeaders) {
        const res = await fetch(`${url}/api/auth/me`, {
          headers: { Authorization: header },
        });
        assert.equal(
          res.status,
          401,
          `Expected HTTP 401 for Authorization="${header}", got ${res.status}`,
        );
      }
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 401 for invalid, unsigned, expired, wrong-signature, or invalid-sub JWTs', async () => {
    const mockPrisma = {
      user: {
        findUnique: async () => {
          throw new Error('DB should not be queried for invalid JWT');
        },
      },
    };

    const { app, url, jwtService } = await createGuardTestApp(mockPrisma);

    const validUuid = '44444444-4444-4444-8444-444444444444';
    const otherSecret = crypto.randomBytes(32).toString('hex');

    // Unsigned alg: none token
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const unsignedPayload = Buffer.from(JSON.stringify({ sub: validUuid })).toString('base64url');
    const unsignedToken = `${unsignedHeader}.${unsignedPayload}.`;

    const expiredToken = await jwtService.signAsync(
      { sub: validUuid, email: 'expired@example.com' },
      { expiresIn: '-10s' },
    );
    const wrongSignatureToken = await jwtService.signAsync(
      { sub: validUuid, email: 'wrongsig@example.com' },
      { secret: otherSecret },
    );
    const missingSubToken = await jwtService.signAsync({ email: 'nosub@example.com' });
    const invalidSubToken = await jwtService.signAsync({ sub: 'not-a-valid-uuid' });

    const invalidTokens = [
      { label: 'garbage token', token: 'not.a.jwt' },
      { label: 'unsigned alg:none token', token: unsignedToken },
      { label: 'expired token', token: expiredToken },
      { label: 'wrong signature token', token: wrongSignatureToken },
      { label: 'missing sub token', token: missingSubToken },
      { label: 'non-UUID sub token', token: invalidSubToken },
    ];

    try {
      for (const { label, token } of invalidTokens) {
        const res = await fetch(`${url}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json();
        assert.equal(res.status, 401, `Expected HTTP 401 for ${label}, got ${res.status}`);
        assert.equal(body.message, 'Unauthorized');
      }
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 401 when JWT is valid but user no longer exists', async () => {
    const deletedUserId = '55555555-5555-4555-8555-555555555555';
    const mockPrisma = {
      user: {
        findUnique: async () => null,
      },
    };

    const { app, url, jwtService } = await createGuardTestApp(mockPrisma);

    try {
      const token = await jwtService.signAsync({
        sub: deletedUserId,
        email: 'deleted@example.com',
      });

      const res = await fetch(`${url}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 401);
    } finally {
      await app.close();
    }
  });

  it('returns HTTP 200 with ONLY safe user fields, uses verified sub (ignoring client-supplied IDs), and never returns passwordHash', async () => {
    const verifiedUserId = '66666666-6666-4666-8666-666666666666';
    const spoofedUserId = '99999999-9999-4999-8999-999999999999';
    const createdAt = new Date('2026-12-07T10:00:00.000Z');
    let queriedWhere = null;
    let queriedSelect = null;

    const mockPrisma = {
      user: {
        findUnique: async ({ where, select }) => {
          queriedWhere = where;
          queriedSelect = select;
          return {
            id: verifiedUserId,
            email: 'student@example.com',
            fullName: 'Anushka Sharma',
            createdAt,
          };
        },
      },
    };

    const { app, url, jwtService } = await createGuardTestApp(mockPrisma);

    try {
      const token = await jwtService.signAsync({
        sub: verifiedUserId,
        email: 'student@example.com',
      });

      const res = await fetch(`${url}/api/auth/me?userId=${spoofedUserId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-user-id': spoofedUserId,
        },
      });

      const rawText = await res.text();
      const body = JSON.parse(rawText);

      assert.equal(res.status, 200);
      assert.deepEqual(queriedWhere, { id: verifiedUserId });
      assert.deepEqual(queriedSelect, {
        id: true,
        email: true,
        fullName: true,
        createdAt: true,
      });
      assert.deepEqual(body, {
        user: {
          id: verifiedUserId,
          email: 'student@example.com',
          fullName: 'Anushka Sharma',
          createdAt: createdAt.toISOString(),
        },
      });
      assert.equal(body.user.passwordHash, undefined);
      assert.ok(!rawText.includes('passwordHash'));
    } finally {
      await app.close();
    }
  });

  it('does not expose sensitive database error details on unexpected DB failure', async () => {
    const verifiedUserId = '77777777-7777-4777-8777-777777777777';
    const mockPrisma = {
      user: {
        findUnique: async () => {
          throw new Error(
            'FATAL: connection error for postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db',
          );
        },
      },
    };

    const { app, url, jwtService } = await createGuardTestApp(mockPrisma);

    try {
      const token = await jwtService.signAsync({
        sub: verifiedUserId,
        email: 'dbfail@example.com',
      });

      const res = await fetch(`${url}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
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
