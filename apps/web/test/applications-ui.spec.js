const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  EMPTY_APPLICATION_FORM,
  buildCreateApplicationPayload,
  formatDisplayDate,
  validateApplicationForm,
} = require("../.test-dist/lib/application-validation");
const {
  ApiClientError,
  createApplication,
  listApplications,
} = require("../.test-dist/lib/api");

function withMockedFetch(handler, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = originalFetch;
    });
}

describe("Application Form Validation & Payload Transformation", () => {
  it("accepts a valid full form and builds a clean trimmed payload without forbidden system fields", () => {
    const values = {
      companyName: "  Google  ",
      jobTitle: "  Software Engineer  ",
      location: "  Bengaluru  ",
      workMode: "HYBRID",
      jobUrl: "https://careers.google.com/jobs/123",
      salaryRange: "  30 LPA  ",
      status: "APPLIED",
      appliedDate: "2026-12-07",
      notes: "  Applied via referral  ",
    };

    const errors = validateApplicationForm(values);
    assert.deepEqual(errors, {});

    const payload = buildCreateApplicationPayload(values);
    assert.deepEqual(payload, {
      companyName: "Google",
      jobTitle: "Software Engineer",
      location: "Bengaluru",
      workMode: "HYBRID",
      jobUrl: "https://careers.google.com/jobs/123",
      salaryRange: "30 LPA",
      status: "APPLIED",
      appliedDate: "2026-12-07",
      notes: "Applied via referral",
    });
    assert.equal("userId" in payload, false);
    assert.equal("id" in payload, false);
    assert.equal("createdAt" in payload, false);
    assert.equal("updatedAt" in payload, false);
  });

  it("omits empty optional fields when building create payload", () => {
    const values = {
      ...EMPTY_APPLICATION_FORM,
      companyName: "Stripe",
      jobTitle: "Backend Intern",
      status: "",
    };

    assert.deepEqual(validateApplicationForm(values), {});
    const payload = buildCreateApplicationPayload(values);
    assert.deepEqual(payload, {
      companyName: "Stripe",
      jobTitle: "Backend Intern",
    });
  });

  it("rejects missing or whitespace-only companyName and jobTitle", () => {
    const errors = validateApplicationForm({
      ...EMPTY_APPLICATION_FORM,
      companyName: "   ",
      jobTitle: "",
    });
    assert.match(errors.companyName, /required/i);
    assert.match(errors.jobTitle, /required/i);
  });

  it("enforces maximum field lengths matching backend DTO rules", () => {
    const errors = validateApplicationForm({
      companyName: "a".repeat(151),
      jobTitle: "b".repeat(151),
      location: "c".repeat(151),
      workMode: "REMOTE",
      jobUrl: `https://example.com/${"d".repeat(490)}`,
      salaryRange: "e".repeat(101),
      status: "SAVED",
      appliedDate: "2026-12-07",
      notes: "f".repeat(5001),
    });

    assert.match(errors.companyName, /150/);
    assert.match(errors.jobTitle, /150/);
    assert.match(errors.location, /150/);
    assert.match(errors.jobUrl, /500/);
    assert.match(errors.salaryRange, /100/);
    assert.match(errors.notes, /5000/);
  });

  it("rejects invalid status, workMode, jobUrl, and appliedDate", () => {
    const errors = validateApplicationForm({
      ...EMPTY_APPLICATION_FORM,
      companyName: "Acme",
      jobTitle: "Engineer",
      status: "INTERVIEWING",
      workMode: "WFH",
      jobUrl: "javascript:alert(1)",
      appliedDate: "2026-02-30",
    });

    assert.match(errors.status, /valid application status/i);
    assert.match(errors.workMode, /valid work mode/i);
    assert.match(errors.jobUrl, /http:\/\/ or https:\/\//i);
    assert.match(errors.appliedDate, /valid date/i);
  });

  it("formats display dates cleanly and handles null or invalid dates", () => {
    assert.equal(formatDisplayDate("2026-12-07T00:00:00.000Z"), "Dec 7, 2026");
    assert.equal(formatDisplayDate(null), "—");
    assert.equal(formatDisplayDate("not-a-date"), "—");
  });
});

describe("Frontend API Client — listApplications & createApplication (Mocked Fetch)", () => {
  it("lists applications using same-origin credentials and handles empty list", async () => {
    let capturedRequest = null;

    await withMockedFetch(
      async (url, init) => {
        capturedRequest = { url: String(url), init };
        return new Response(JSON.stringify({ applications: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
      async () => {
        const result = await listApplications();
        assert.deepEqual(result, { applications: [] });
        assert.equal(capturedRequest.url, "/api/applications");
        assert.equal(capturedRequest.init.method, "GET");
        assert.equal(capturedRequest.init.credentials, "same-origin");
        assert.equal(capturedRequest.init.headers.Authorization, undefined);
      },
    );
  });

  it("creates an application via POST /api/applications and parses backend validation errors", async () => {
    const createdApp = {
      id: "11111111-1111-4111-8111-111111111111",
      userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      companyName: "Google",
      jobTitle: "SWE",
      location: null,
      workMode: null,
      jobUrl: null,
      salaryRange: null,
      status: "SAVED",
      appliedDate: null,
      notes: null,
      createdAt: "2026-12-07T10:00:00.000Z",
      updatedAt: "2026-12-07T10:00:00.000Z",
    };

    await withMockedFetch(
      async () =>
        new Response(JSON.stringify({ application: createdApp }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      async () => {
        const result = await createApplication({
          companyName: "Google",
          jobTitle: "SWE",
        });
        assert.deepEqual(result, { application: createdApp });
      },
    );

    await withMockedFetch(
      async () =>
        new Response(
          JSON.stringify({
            message: ["companyName is required", "jobTitle is required"],
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      async () => {
        await assert.rejects(
          () => createApplication({ companyName: "", jobTitle: "" }),
          (err) => {
            assert.ok(err instanceof ApiClientError);
            assert.equal(err.status, 400);
            assert.deepEqual(err.messages, [
              "companyName is required",
              "jobTitle is required",
            ]);
            return true;
          },
        );
      },
    );
  });
});
