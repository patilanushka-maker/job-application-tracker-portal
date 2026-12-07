require('reflect-metadata');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { BadRequestException } = require('@nestjs/common');
const {
  CreateApplicationDto,
} = require('../dist/modules/applications/dto/create-application.dto');
const {
  UpdateApplicationDto,
} = require('../dist/modules/applications/dto/update-application.dto');
const { createGlobalValidationPipe } = require('../dist/main');

const pipe = createGlobalValidationPipe();

async function validateCreate(payload) {
  return pipe.transform(payload, { type: 'body', metatype: CreateApplicationDto });
}

async function validateUpdate(payload) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateApplicationDto });
}

async function assertBadRequest(fn, label) {
  let caught = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert.ok(
    caught instanceof BadRequestException,
    `Expected BadRequestException for ${label}`,
  );
  assert.equal(caught.getStatus(), 400);
  return caught.getResponse();
}

describe('CreateApplicationDto Validation', () => {
  it('accepts a valid full payload, trims strings, and preserves appliedDate as an ISO string', async () => {
    const result = await validateCreate({
      companyName: '  Google  ',
      jobTitle: '  Software Engineer  ',
      location: '  Bengaluru, India  ',
      workMode: 'HYBRID',
      jobUrl: 'https://careers.google.com/jobs/123',
      salaryRange: '  25-35 LPA  ',
      status: 'APPLIED',
      appliedDate: '2026-12-07T10:00:00.000Z',
      notes: 'Referred by alumnus',
    });

    assert.ok(result instanceof CreateApplicationDto);
    assert.equal(result.companyName, 'Google');
    assert.equal(result.jobTitle, 'Software Engineer');
    assert.equal(result.location, 'Bengaluru, India');
    assert.equal(result.workMode, 'HYBRID');
    assert.equal(result.jobUrl, 'https://careers.google.com/jobs/123');
    assert.equal(result.salaryRange, '25-35 LPA');
    assert.equal(result.status, 'APPLIED');
    assert.equal(typeof result.appliedDate, 'string');
    assert.equal(result.appliedDate, '2026-12-07T10:00:00.000Z');
    assert.equal(result.notes, 'Referred by alumnus');
  });

  it('accepts minimal payload when optional fields are omitted', async () => {
    const result = await validateCreate({
      companyName: 'Stripe',
      jobTitle: 'Backend Intern',
    });

    assert.ok(result instanceof CreateApplicationDto);
    assert.equal(result.companyName, 'Stripe');
    assert.equal(result.jobTitle, 'Backend Intern');
    assert.equal(result.status, undefined);
    assert.equal(result.workMode, undefined);
  });

  it('rejects missing, empty, or whitespace-only companyName and jobTitle', async () => {
    await assertBadRequest(
      () => validateCreate({ jobTitle: 'Backend Engineer' }),
      'missing companyName',
    );
    await assertBadRequest(
      () => validateCreate({ companyName: 'Acme' }),
      'missing jobTitle',
    );
    await assertBadRequest(
      () => validateCreate({ companyName: '   ', jobTitle: 'Backend Engineer' }),
      'whitespace-only companyName',
    );
    await assertBadRequest(
      () => validateCreate({ companyName: 'Acme', jobTitle: '' }),
      'empty jobTitle',
    );
  });

  it('rejects invalid workMode and non-canonical status values', async () => {
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          workMode: 'WFH',
        }),
      'invalid workMode',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          status: 'INTERVIEWING',
        }),
      'non-canonical status INTERVIEWING',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          status: 'REJECTED',
        }),
      'non-canonical status REJECTED',
    );
  });

  it('rejects invalid jobUrl and non-HTTP/HTTPS protocols', async () => {
    const badUrls = [
      'not-a-url',
      'example.com/jobs/1',
      'javascript:alert(1)',
      'ftp://files.example.com/job',
      'file:///etc/passwd',
    ];

    for (const jobUrl of badUrls) {
      await assertBadRequest(
        () =>
          validateCreate({
            companyName: 'Acme',
            jobTitle: 'Engineer',
            jobUrl,
          }),
        `bad jobUrl (${jobUrl})`,
      );
    }
  });

  it('rejects invalid appliedDate strings', async () => {
    for (const appliedDate of ['not-a-date', '2026-13-45', '07/12/2026']) {
      await assertBadRequest(
        () =>
          validateCreate({
            companyName: 'Acme',
            jobTitle: 'Engineer',
            appliedDate,
          }),
        `invalid appliedDate (${appliedDate})`,
      );
    }
  });

  it('enforces maximum field lengths', async () => {
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'a'.repeat(151),
          jobTitle: 'Engineer',
        }),
      'companyName > 150',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'a'.repeat(151),
        }),
      'jobTitle > 150',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          location: 'a'.repeat(151),
        }),
      'location > 150',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          jobUrl: `https://example.com/${'a'.repeat(490)}`,
        }),
      'jobUrl > 500',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          salaryRange: 'a'.repeat(101),
        }),
      'salaryRange > 100',
    );
    await assertBadRequest(
      () =>
        validateCreate({
          companyName: 'Acme',
          jobTitle: 'Engineer',
          notes: 'a'.repeat(5001),
        }),
      'notes > 5000',
    );
  });

  it('rejects unexpected properties including userId, id, createdAt, and updatedAt', async () => {
    const forbiddenFields = [
      { userId: '11111111-1111-4111-8111-111111111111' },
      { id: '22222222-2222-4222-8222-222222222222' },
      { createdAt: '2026-12-07T00:00:00.000Z' },
      { updatedAt: '2026-12-07T00:00:00.000Z' },
      { unknownField: 'nope' },
    ];

    for (const extra of forbiddenFields) {
      await assertBadRequest(
        () =>
          validateCreate({
            companyName: 'Acme',
            jobTitle: 'Engineer',
            ...extra,
          }),
        `unexpected field ${Object.keys(extra)[0]}`,
      );
    }
  });

  it('reports multiple validation errors together', async () => {
    const response = await assertBadRequest(
      () =>
        validateCreate({
          companyName: '',
          jobTitle: '',
          status: 'INVALID_STATUS',
          workMode: 'INVALID_MODE',
          jobUrl: 'javascript:alert(1)',
        }),
      'multiple validation errors',
    );

    assert.ok(Array.isArray(response.message));
    assert.ok(response.message.length >= 4);
  });
});

describe('UpdateApplicationDto Validation', () => {
  it('accepts valid partial update payloads', async () => {
    const statusUpdate = await validateUpdate({ status: 'TECH' });
    assert.ok(statusUpdate instanceof UpdateApplicationDto);
    assert.equal(statusUpdate.status, 'TECH');

    const companyUpdate = await validateUpdate({
      companyName: '  Updated Corp  ',
      appliedDate: '2026-12-07',
    });
    assert.equal(companyUpdate.companyName, 'Updated Corp');
    assert.equal(typeof companyUpdate.appliedDate, 'string');
    assert.equal(companyUpdate.appliedDate, '2026-12-07');
  });

  it('rejects an empty update body {} with HTTP 400', async () => {
    const response = await assertBadRequest(
      () => validateUpdate({}),
      'empty update body',
    );
    assert.ok(Array.isArray(response.message));
    assert.ok(
      response.message.some((m) => /at least one updatable field/i.test(m)),
    );
  });

  it('rejects an update body containing only unknown fields (including userId)', async () => {
    await assertBadRequest(
      () => validateUpdate({ userId: '11111111-1111-4111-8111-111111111111' }),
      'only userId in update body',
    );
    await assertBadRequest(
      () => validateUpdate({ status: 'OA', userId: '11111111-1111-4111-8111-111111111111' }),
      'valid field plus userId in update body',
    );
  });

  it('rejects whitespace-only companyName or jobTitle when provided in update', async () => {
    await assertBadRequest(
      () => validateUpdate({ companyName: '   ' }),
      'whitespace-only companyName in update',
    );
    await assertBadRequest(
      () => validateUpdate({ jobTitle: '   ' }),
      'whitespace-only jobTitle in update',
    );
  });
});
