const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { NextRequest, NextResponse } = require("next/server");
const {
  AUTH_COOKIE_MAX_AGE_SECONDS,
  AUTH_COOKIE_NAME,
  clearSessionCookie,
  forwardAuthenticatedRequest,
  forwardAuthMutation,
  getAuthCookieOptions,
  isSameOriginRequest,
} = require("../.test-dist/lib/server-proxy");

function withMockedFetch(handler, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = originalFetch;
    });
}

describe("Next.js Route Handler Security — Auth Cookies & Token Stripping", () => {
  it("login sets HttpOnly SameSite=Lax cookie and strips accessToken from browser response", async () => {
    const fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.signature";
    const mockUser = {
      id: "11111111-1111-4111-8111-111111111111",
      email: "student@example.com",
      fullName: "Anushka",
      createdAt: "2026-12-07T10:00:00.000Z",
    };

    let fetchedUrl = null;
    await withMockedFetch(
      async (url) => {
        fetchedUrl = String(url);
        return new Response(
          JSON.stringify({ user: mockUser, accessToken: fakeJwt }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
      async () => {
        const req = new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            email: "student@example.com",
            password: "Password123!",
          }),
        });

        const res = await forwardAuthMutation(req, "/api/auth/login");
        const rawBody = await res.text();
        const body = JSON.parse(rawBody);
        const setCookie = res.headers.get("set-cookie") || "";

        assert.equal(fetchedUrl, "http://localhost:4000/api/auth/login");
        assert.equal(res.status, 200);
        assert.deepEqual(body, { user: mockUser });
        assert.equal(body.accessToken, undefined);
        assert.ok(!rawBody.includes(fakeJwt));
        assert.ok(!rawBody.includes("accessToken"));

        assert.ok(setCookie.includes(`${AUTH_COOKIE_NAME}=${fakeJwt}`));
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /SameSite=lax/i);
        assert.match(setCookie, /Path=\//i);
        assert.match(
          setCookie,
          new RegExp(`Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}`, "i"),
        );
      },
    );
  });

  it("registration sets HttpOnly cookie and strips accessToken from browser response", async () => {
    const fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTIifQ.signature";
    const mockUser = {
      id: "22222222-2222-4222-8222-222222222222",
      email: "newuser@example.com",
      fullName: "New Student",
      createdAt: "2026-12-07T10:00:00.000Z",
    };

    await withMockedFetch(
      async () =>
        new Response(
          JSON.stringify({ user: mockUser, accessToken: fakeJwt }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      async () => {
        const req = new NextRequest("http://localhost:3000/api/auth/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            fullName: "New Student",
            email: "newuser@example.com",
            password: "Password123!",
          }),
        });

        const res = await forwardAuthMutation(req, "/api/auth/register");
        const rawBody = await res.text();
        const body = JSON.parse(rawBody);
        const setCookie = res.headers.get("set-cookie") || "";

        assert.equal(res.status, 201);
        assert.deepEqual(body, { user: mockUser });
        assert.ok(!rawBody.includes(fakeJwt));
        assert.ok(!rawBody.includes("accessToken"));
        assert.ok(setCookie.includes(`${AUTH_COOKIE_NAME}=${fakeJwt}`));
        assert.match(setCookie, /HttpOnly/i);
      },
    );
  });
});

describe("Next.js Route Handler Security — Authenticated Forwarding & Session Clearing", () => {
  it("reads cookie server-side, attaches Authorization Bearer header, and never leaks token in response", async () => {
    const fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTMifQ.signature";
    let capturedAuthHeader = null;

    await withMockedFetch(
      async (_url, init) => {
        capturedAuthHeader = init?.headers?.Authorization;
        return new Response(JSON.stringify({ applications: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
      async () => {
        const req = new NextRequest("http://localhost:3000/api/applications", {
          method: "GET",
          headers: { Cookie: `${AUTH_COOKIE_NAME}=${fakeJwt}` },
        });

        const res = await forwardAuthenticatedRequest(req, "/api/applications");
        const rawBody = await res.text();

        assert.equal(res.status, 200);
        assert.equal(capturedAuthHeader, `Bearer ${fakeJwt}`);
        assert.deepEqual(JSON.parse(rawBody), { applications: [] });
        assert.ok(!rawBody.includes(fakeJwt));
      },
    );
  });

  it("rejects missing cookie with HTTP 401 without calling NestJS", async () => {
    let fetchCalls = 0;

    await withMockedFetch(
      async () => {
        fetchCalls += 1;
        return new Response("{}", { status: 200 });
      },
      async () => {
        const req = new NextRequest("http://localhost:3000/api/auth/me", {
          method: "GET",
        });

        const res = await forwardAuthenticatedRequest(req, "/api/auth/me");
        assert.equal(res.status, 401);
        assert.equal(fetchCalls, 0);
      },
    );
  });

  it("clears the HttpOnly cookie when NestJS responds with HTTP 401", async () => {
    const expiredJwt = "eyJhbGciOiJIUzI1NiJ9.expired.sig";

    await withMockedFetch(
      async () =>
        new Response(JSON.stringify({ message: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      async () => {
        const req = new NextRequest("http://localhost:3000/api/auth/me", {
          method: "GET",
          headers: { Cookie: `${AUTH_COOKIE_NAME}=${expiredJwt}` },
        });

        const res = await forwardAuthenticatedRequest(req, "/api/auth/me");
        const setCookie = res.headers.get("set-cookie") || "";

        assert.equal(res.status, 401);
        assert.ok(setCookie.includes(`${AUTH_COOKIE_NAME}=;`));
        assert.match(setCookie, /Max-Age=0/i);
        assert.match(setCookie, /HttpOnly/i);
      },
    );
  });

  it("clears session cookie via clearSessionCookie with Max-Age=0 and HttpOnly", () => {
    const nextRes = NextResponse.json({ loggedOut: true }, { status: 200 });
    clearSessionCookie(nextRes);
    const setCookie = nextRes.headers.get("set-cookie") || "";

    assert.equal(nextRes.status, 200);
    assert.ok(setCookie.includes(`${AUTH_COOKIE_NAME}=;`));
    assert.match(setCookie, /Max-Age=0/i);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=lax/i);
    assert.match(setCookie, /Path=\//i);
  });
});

describe("Next.js Route Handler Security — CSRF Protection, Cookie Flags & Error Sanitization", () => {
  it("rejects cross-origin, missing-origin, malformed-origin, and spoofed-Host mutations with HTTP 403", async () => {
    let fetchCalls = 0;

    await withMockedFetch(
      async () => {
        fetchCalls += 1;
        return new Response("{}", { status: 200 });
      },
      async () => {
        const cases = [
          {
            label: "cross-origin POST",
            req: new NextRequest("http://localhost:3000/api/applications", {
              method: "POST",
              headers: {
                Origin: "https://evil.example",
                Cookie: `${AUTH_COOKIE_NAME}=token`,
              },
              body: JSON.stringify({ companyName: "X", jobTitle: "Y" }),
            }),
          },
          {
            label: "cross-site Sec-Fetch-Site PATCH",
            req: new NextRequest("http://localhost:3000/api/applications/1", {
              method: "PATCH",
              headers: {
                Origin: "http://localhost:3000",
                "Sec-Fetch-Site": "cross-site",
                Cookie: `${AUTH_COOKIE_NAME}=token`,
              },
              body: JSON.stringify({ status: "APPLIED" }),
            }),
          },
          {
            label: "missing Origin and Referer DELETE",
            req: new NextRequest("http://localhost:3000/api/applications/1", {
              method: "DELETE",
              headers: { Cookie: `${AUTH_COOKIE_NAME}=token` },
            }),
          },
          {
            label: "malformed Origin POST",
            req: new NextRequest("http://localhost:3000/api/applications", {
              method: "POST",
              headers: {
                Origin: "not-a-valid-url",
                Cookie: `${AUTH_COOKIE_NAME}=token`,
              },
            }),
          },
          {
            label: "spoofed Host and X-Forwarded-Host headers",
            req: new NextRequest("http://localhost:3000/api/applications", {
              method: "POST",
              headers: {
                Host: "evil.example",
                "X-Forwarded-Host": "evil.example",
                Origin: "http://evil.example",
                Cookie: `${AUTH_COOKIE_NAME}=token`,
              },
            }),
          },
        ];

        for (const { label, req } of cases) {
          assert.equal(
            isSameOriginRequest(req),
            false,
            `Expected isSameOriginRequest=false for ${label}`,
          );
          const res = await forwardAuthenticatedRequest(
            req,
            "/api/applications",
          );
          assert.equal(
            res.status,
            403,
            `Expected HTTP 403 for ${label}, got ${res.status}`,
          );
        }

        assert.equal(fetchCalls, 0);
      },
    );
  });

  it("enables Secure cookie flag in production and disables it in development", () => {
    const prodOptions = getAuthCookieOptions(AUTH_COOKIE_MAX_AGE_SECONDS, {
      NODE_ENV: "production",
    });
    assert.equal(prodOptions.httpOnly, true);
    assert.equal(prodOptions.sameSite, "lax");
    assert.equal(prodOptions.path, "/");
    assert.equal(prodOptions.secure, true);
    assert.equal(prodOptions.maxAge, 86400);

    const devOptions = getAuthCookieOptions(AUTH_COOKIE_MAX_AGE_SECONDS, {
      NODE_ENV: "development",
    });
    assert.equal(devOptions.secure, false);
  });

  it("sanitizes upstream 5xx backend errors so internal secrets or DB URLs are never leaked", async () => {
    await withMockedFetch(
      async () =>
        new Response(
          JSON.stringify({
            message:
              "FATAL: postgresql://secret_user:super_secret_pw@localhost:5432/job_tracker_db",
            stack: "Error: sensitive stack trace",
          }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
      async () => {
        const req = new NextRequest("http://localhost:3000/api/applications", {
          method: "GET",
          headers: { Cookie: `${AUTH_COOKIE_NAME}=valid-token` },
        });

        const res = await forwardAuthenticatedRequest(req, "/api/applications");
        const rawBody = await res.text();
        const body = JSON.parse(rawBody);

        assert.equal(res.status, 500);
        assert.deepEqual(body, {
          message: "Something went wrong. Please try again.",
        });
        assert.ok(!rawBody.includes("postgresql://"));
        assert.ok(!rawBody.includes("super_secret_pw"));
        assert.ok(!rawBody.includes("stack"));
      },
    );
  });
});
