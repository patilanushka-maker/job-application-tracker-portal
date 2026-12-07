require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { BadRequestException } = require('@nestjs/common');
const { IsEmail, IsString } = require('class-validator');
const { getAuthConfig } = require('../dist/config/auth.config');
const {
  GLOBAL_VALIDATION_PIPE_OPTIONS,
  createGlobalValidationPipe,
} = require('../dist/main');

describe('getAuthConfig (JWT Configuration Validation)', () => {
  it('rejects missing or blank JWT_SECRET', () => {
    assert.throws(
      () => getAuthConfig({}),
      /JWT_SECRET is missing/i,
    );
    assert.throws(
      () => getAuthConfig({ JWT_SECRET: '   ' }),
      /JWT_SECRET is missing/i,
    );
  });

  it('rejects placeholder JWT_SECRET without exposing the secret value', () => {
    const placeholder = 'replace-with-a-strong-random-secret';
    assert.throws(
      () => getAuthConfig({ JWT_SECRET: placeholder }),
      (err) => {
        assert.match(err.message, /placeholder/i);
        assert.ok(!err.message.includes(placeholder));
        return true;
      },
    );
  });

  it('rejects weak JWT_SECRET shorter than 32 bytes or with low character diversity', () => {
    const shortSecret = 'short-secret-12345';
    assert.throws(
      () => getAuthConfig({ JWT_SECRET: shortSecret }),
      (err) => {
        assert.match(err.message, /too weak/i);
        assert.ok(!err.message.includes(shortSecret));
        return true;
      },
    );

    const repeatedSecret = 'a'.repeat(40);
    assert.throws(
      () => getAuthConfig({ JWT_SECRET: repeatedSecret }),
      (err) => {
        assert.match(err.message, /too weak/i);
        assert.ok(!err.message.includes(repeatedSecret));
        return true;
      },
    );
  });

  it('accepts a valid strong JWT_SECRET and defaults JWT_EXPIRES_IN to 1d', () => {
    const strongSecret = crypto.randomBytes(32).toString('hex');
    const config = getAuthConfig({ JWT_SECRET: strongSecret });

    assert.equal(config.jwtSecret, strongSecret);
    assert.equal(config.jwtExpiresIn, '1d');
  });

  it('uses custom JWT_EXPIRES_IN when provided and falls back to 1d when blank', () => {
    const strongSecret = crypto.randomBytes(32).toString('hex');

    const custom = getAuthConfig({
      JWT_SECRET: strongSecret,
      JWT_EXPIRES_IN: '2h',
    });
    assert.equal(custom.jwtExpiresIn, '2h');

    const blank = getAuthConfig({
      JWT_SECRET: strongSecret,
      JWT_EXPIRES_IN: '   ',
    });
    assert.equal(blank.jwtExpiresIn, '1d');
  });
});

describe('Global ValidationPipe Configuration', () => {
  it('enables whitelist, forbidNonWhitelisted, and transform', () => {
    assert.equal(GLOBAL_VALIDATION_PIPE_OPTIONS.whitelist, true);
    assert.equal(GLOBAL_VALIDATION_PIPE_OPTIONS.forbidNonWhitelisted, true);
    assert.equal(GLOBAL_VALIDATION_PIPE_OPTIONS.transform, true);
  });

  it('transforms valid payloads and rejects unknown or invalid fields', async () => {
    class SampleDto {}
    IsEmail()(SampleDto.prototype, 'email');
    IsString()(SampleDto.prototype, 'name');

    const pipe = createGlobalValidationPipe();
    const metadata = { type: 'body', metatype: SampleDto };

    const valid = await pipe.transform(
      { email: 'student@example.com', name: 'Anushka' },
      metadata,
    );
    assert.ok(valid instanceof SampleDto);
    assert.equal(valid.email, 'student@example.com');

    await assert.rejects(
      () =>
        pipe.transform(
          { email: 'student@example.com', name: 'Anushka', extraField: 'nope' },
          metadata,
        ),
      (err) => err instanceof BadRequestException,
    );

    await assert.rejects(
      () => pipe.transform({ email: 'not-an-email', name: 'Anushka' }, metadata),
      (err) => err instanceof BadRequestException,
    );
  });
});
