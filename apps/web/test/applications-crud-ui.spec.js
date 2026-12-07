const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  buildUpdateApplicationPayload,
  formatDisplayDate,
  toApplicationFormValues,
  validateApplicationForm,
} = require("../.test-dist/lib/application-validation");
const {
  ApiClientError,
  deleteApplication,
  getApplication,
  updateApplication,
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

const SAMPLE_APP = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  companyName: "Google",
  jobTitle: "Software Engineer",
  location: "Bengaluru",
  workMode: "HYBRID",
  jobUrl: "https://careers.google.com/jobs/123",
  salaryRange: "30 LPA",
  status: "APPLIED",
  appliedDate: "2026-12-07T00:00:00.000Z",
  notes: "Referred by alumnus",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-07T10:00:00.000Z",
};

describe("Details Formatting & Edit Form Prepopulation / Payload", () => {
  it("formats detail dates cleanly and prepopulates form values including nullable fields", () => {
    assert.equal(formatDisplayDate(SAMPLE_APP.appliedDate), "Dec 7, 2026");
    assert.equal(formatDisplayDate(SAMPLE_APP.createdAt), "Dec 1, 2026");

    const fullValues = toApplicationFormValues(SAMPLE_APP);
    assert.deepEqual(fullValues, {
      companyName: "Google",
      jobTitle: "Software Engineer",
      location: "Bengaluru",
      workMode: "HYBRID",
      jobUrl: "https://careers.google.com/jobs/123",
      salaryRange: "30 LPA",
      status: "APPLIED",
      appliedDate: "2026-12-07",
      notes: "Referred by alumnus",
    });

    const nullableValues = toApplicationFormValues({
      ...SAMPLE_APP,
      location: null,
      workMode: null,
      jobUrl: null,
      salaryRange: null,
      appliedDate: null,
      notes: null,
    });
    assert.equal(nullableValues.location, "");
    assert.equal(nullableValues.workMode, "");
    assert.equal(nullableValues.appliedDate, "");
    assert.equal(nullableValues.notes, "");
  });

  it("builds update payload with ONLY changed editable fields and never system fields", () => {
    const initial = toApplicationFormValues(SAMPLE_APP);

    // No changes -> empty object (Edit page blocks empty PATCH)
    assert.deepEqual(buildUpdateApplicationPayload(initial, initial), {});

    // Changed status and companyName -> only those two fields
    const updatedValues = {
      ...initial,
      companyName: "  Google Cloud  ",
      status: "TECH",
      notes: "", // empty optional field is omitted
    };
    assert.deepEqual(validateApplicationForm(updatedValues), {});

    const payload = buildUpdateApplicationPayload(updatedValues, initial);
    assert.deepEqual(payload, {
      companyName: "Google Cloud",
      status: "TECH",
    });
    assert.equal("id" in payload, false);
    assert.equal("userId" in payload, false);
    assert.equal("createdAt" in payload, false);
    assert.equal("updatedAt" in payload, false);
  });

  it("rejects empty required fields during edit validation", () => {
    const initial = toApplicationFormValues(SAMPLE_APP);
    const errors = validateApplicationForm({
      ...initial,
      companyName: "   ",
      jobTitle: "",
    });
    assert.match(errors.companyName, /required/i);
    assert.match(errors.jobTitle, /required/i);
  });
});

describe("Frontend API Client — getApplication, updateApplication, deleteApplication (Mocked Fetch)", () => {
  it("fetches and updates an application via same-origin routes and handles API errors", async () => {
    let capturedPatch = null;

    await withMockedFetch(
      async () =>
        new Response(JSON.stringify({ application: SAMPLE_APP }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      async () => {
        const res = await getApplication(SAMPLE_APP.id);
        assert.deepEqual(res, { application: SAMPLE_APP });
      },
    );

    await withMockedFetch(
      async (url, init) => {
        capturedPatch = { url: String(url), init };
        return new Response(
          JSON.stringify({ application: { ...SAMPLE_APP, status: "TECH" } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
      async () => {
        const res = await updateApplication(SAMPLE_APP.id, { status: "TECH" });
        assert.equal(res.application.status, "TECH");
        assert.equal(capturedPatch.url, `/api/applications/${SAMPLE_APP.id}`);
        assert.equal(capturedPatch.init.method, "PATCH");
        assert.equal(capturedPatch.init.credentials, "same-origin");
        assert.equal(capturedPatch.init.headers.Authorization, undefined);
      },
    );

    await withMockedFetch(
      async () =>
        new Response(JSON.stringify({ message: "Application not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }),
      async () => {
        await assert.rejects(
          () => updateApplication(SAMPLE_APP.id, { status: "OFFER" }),
          (err) => {
            assert.ok(err instanceof ApiClientError);
            assert.equal(err.status, 404);
            assert.equal(err.message, "Application not found");
            return true;
          },
        );
      },
    );
  });

  it("enforces explicit confirmation before delete, prevents duplicate delete calls, and handles delete errors", async () => {
    let deleteCalls = 0;

    await withMockedFetch(
      async (url, init) => {
        deleteCalls += 1;
        assert.equal(String(url), `/api/applications/${SAMPLE_APP.id}`);
        assert.equal(init.method, "DELETE");
        assert.equal(init.credentials, "same-origin");
        return new Response(
          JSON.stringify({ deleted: true, id: SAMPLE_APP.id }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
      async () => {
        // Simulating modal state: Cancel never calls deleteApplication
        let modalOpen = true;
        let isDeleting = false;

        function cancelDelete() {
          if (!isDeleting) {
            modalOpen = false;
          }
        }

        async function confirmDelete() {
          if (isDeleting) {
            return null;
          }
          isDeleting = true;
          try {
            return await deleteApplication(SAMPLE_APP.id);
          } finally {
            isDeleting = false;
          }
        }

        cancelDelete();
        assert.equal(modalOpen, false);
        assert.equal(deleteCalls, 0);

        // Confirm delete twice concurrently -> duplicate call prevented
        const [first, second] = await Promise.all([
          confirmDelete(),
          confirmDelete(),
        ]);
        assert.deepEqual(first, { deleted: true, id: SAMPLE_APP.id });
        assert.equal(second, null);
        assert.equal(deleteCalls, 1);
      },
    );

    // Delete API error handling
    await withMockedFetch(
      async () =>
        new Response(
          JSON.stringify({ message: "Something went wrong. Please try again." }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
      async () => {
        await assert.rejects(
          () => deleteApplication(SAMPLE_APP.id),
          (err) => {
            assert.ok(err instanceof ApiClientError);
            assert.equal(err.status, 500);
            return true;
          },
        );
      },
    );
  });
});
