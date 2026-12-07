import { NextRequest, NextResponse } from "next/server";

export const AUTH_COOKIE_NAME = "job_tracker_session";
export const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24; // 1 day (matches backend JWT_EXPIRES_IN default)
const STATE_CHANGING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function getBackendBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.API_URL || "http://localhost:4000").replace(/\/+$/, "");
}

/**
 * Returns the trusted frontend origin from server-side configuration.
 * Never derives expected origin from untrusted Host or X-Forwarded-Host headers.
 */
export function getTrustedOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const configured = (env.APP_ORIGIN || "http://localhost:3000").trim();
  return new URL(configured).origin;
}

export function getAuthCookieOptions(
  maxAge = AUTH_COOKIE_MAX_AGE_SECONDS,
  env: NodeJS.ProcessEnv = process.env,
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: env.NODE_ENV === "production",
    maxAge,
  };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  response.cookies.set(
    AUTH_COOKIE_NAME,
    token,
    getAuthCookieOptions(AUTH_COOKIE_MAX_AGE_SECONDS, env),
  );
}

export function clearSessionCookie(
  response: NextResponse,
  env: NodeJS.ProcessEnv = process.env,
): void {
  response.cookies.set(AUTH_COOKIE_NAME, "", getAuthCookieOptions(0, env));
}

/**
 * Verifies same-origin for state-changing requests against the trusted APP_ORIGIN.
 * Fails closed when Origin/Referer are missing, malformed, or cross-origin.
 */
export function isSameOriginRequest(
  request: NextRequest,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = getTrustedOrigin(env);
  } catch {
    return false;
  }

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      return new URL(originHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  // Fail closed: require Origin or Referer on state-changing requests.
  return false;
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function sanitizeErrorBody(status: number, data: unknown): { message: string | string[] } {
  if (status >= 500) {
    return { message: "Something went wrong. Please try again." };
  }

  if (typeof data === "object" && data !== null && "message" in data) {
    const raw = (data as { message?: unknown }).message;
    if (Array.isArray(raw)) {
      const safeStrings = raw.filter(
        (item): item is string => typeof item === "string",
      );
      if (safeStrings.length > 0) {
        return { message: safeStrings };
      }
    }
    if (typeof raw === "string" && raw.trim().length > 0) {
      return { message: raw };
    }
  }

  return { message: "Request failed" };
}

export async function forwardAuthMutation(
  request: NextRequest,
  backendPath: "/api/auth/login" | "/api/auth/register",
): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { message: "Invalid request origin" },
      { status: 403 },
    );
  }

  let body: string;
  try {
    body = await request.text();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body" },
      { status: 400 },
    );
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${getBackendBaseUrl()}${backendPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { message: "Authentication service unavailable" },
      { status: 502 },
    );
  }

  const data = await parseJsonSafely(backendResponse);

  if (!backendResponse.ok) {
    return NextResponse.json(
      sanitizeErrorBody(backendResponse.status, data),
      { status: backendResponse.status },
    );
  }

  const accessToken =
    typeof data === "object" &&
    data !== null &&
    "accessToken" in data &&
    typeof (data as { accessToken?: unknown }).accessToken === "string"
      ? (data as { accessToken: string }).accessToken
      : null;

  const user =
    typeof data === "object" && data !== null && "user" in data
      ? (data as { user: unknown }).user
      : null;

  if (!accessToken || !user) {
    return NextResponse.json(
      { message: "Unexpected authentication response" },
      { status: 502 },
    );
  }

  // Return only safe user info to browser JS; store JWT exclusively in HttpOnly cookie.
  const response = NextResponse.json({ user }, { status: backendResponse.status });
  setSessionCookie(response, accessToken);
  return response;
}

export async function forwardAuthenticatedRequest(
  request: NextRequest,
  backendPath: string,
): Promise<NextResponse> {
  if (
    STATE_CHANGING_METHODS.has(request.method) &&
    !isSameOriginRequest(request)
  ) {
    return NextResponse.json(
      { message: "Invalid request origin" },
      { status: 403 },
    );
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  let body: string | undefined;
  if (STATE_CHANGING_METHODS.has(request.method) && request.method !== "DELETE") {
    body = await request.text();
    if (body) {
      headers["Content-Type"] = "application/json";
    }
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${getBackendBaseUrl()}${backendPath}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { message: "Backend service unavailable" },
      { status: 502 },
    );
  }

  const data = await parseJsonSafely(backendResponse);

  if (!backendResponse.ok) {
    const errorResponse = NextResponse.json(
      sanitizeErrorBody(backendResponse.status, data),
      { status: backendResponse.status },
    );

    // Clear invalid or expired session cookies when NestJS returns 401.
    if (backendResponse.status === 401) {
      clearSessionCookie(errorResponse);
    }

    return errorResponse;
  }

  return NextResponse.json(data ?? { message: "OK" }, {
    status: backendResponse.status,
  });
}
