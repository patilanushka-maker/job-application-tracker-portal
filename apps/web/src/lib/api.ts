import type {
  AuthResponse,
  CreateApplicationPayload,
  JobApplication,
  LoginPayload,
  RegisterPayload,
  UpdateApplicationPayload,
  User,
} from "../types/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly messages: string[];

  constructor(status: number, messages: string[]) {
    super(messages[0] || "An unexpected error occurred");
    this.name = "ApiClientError";
    this.status = status;
    this.messages = messages;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const messages = extractErrorMessages(parsed, response.status);
    throw new ApiClientError(response.status, messages);
  }

  return parsed as T;
}

function extractErrorMessages(payload: unknown, status: number): string[] {
  if (typeof payload === "object" && payload !== null && "message" in payload) {
    const raw = (payload as { message?: unknown }).message;
    if (Array.isArray(raw)) {
      const strings = raw.filter(
        (item): item is string => typeof item === "string",
      );
      if (strings.length > 0) {
        return strings;
      }
    }
    if (typeof raw === "string" && raw.trim().length > 0) {
      return [raw];
    }
  }

  if (status === 401) {
    return ["Your session has expired. Please sign in again."];
  }
  if (status === 403) {
    return ["Request blocked due to invalid origin."];
  }
  if (status === 404) {
    return ["The requested resource was not found."];
  }
  return ["Something went wrong. Please try again."];
}

export function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: payload,
  });
}

export function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: payload,
  });
}

export function logoutUser(): Promise<{ loggedOut: true }> {
  return apiRequest<{ loggedOut: true }>("/auth/logout", {
    method: "POST",
  });
}

export function getCurrentUser(): Promise<{ user: User }> {
  return apiRequest<{ user: User }>("/auth/me", {
    method: "GET",
  });
}

export function listApplications(): Promise<{
  applications: JobApplication[];
}> {
  return apiRequest<{ applications: JobApplication[] }>("/applications", {
    method: "GET",
  });
}

export function getApplication(
  id: string,
): Promise<{ application: JobApplication }> {
  return apiRequest<{ application: JobApplication }>(`/applications/${id}`, {
    method: "GET",
  });
}

export function createApplication(
  payload: CreateApplicationPayload,
): Promise<{ application: JobApplication }> {
  return apiRequest<{ application: JobApplication }>("/applications", {
    method: "POST",
    body: payload,
  });
}

export function updateApplication(
  id: string,
  payload: UpdateApplicationPayload,
): Promise<{ application: JobApplication }> {
  return apiRequest<{ application: JobApplication }>(`/applications/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteApplication(
  id: string,
): Promise<{ deleted: true; id: string }> {
  return apiRequest<{ deleted: true; id: string }>(`/applications/${id}`, {
    method: "DELETE",
  });
}
