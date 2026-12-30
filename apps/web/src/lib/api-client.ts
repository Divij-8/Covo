export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    request_id?: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { details?: unknown; requestId?: string },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.requestId = options?.requestId;
  }
}

const DEFAULT_API_BASE_URL = "http://localhost:8000";

function authHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!token) return headers;
  if (token.startsWith(DEMO_AUTH_TOKEN_PREFIX)) {
    headers["X-Dev-Auth-Subject"] = token.slice(DEMO_AUTH_TOKEN_PREFIX.length);
  } else {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/** Demo tokens are not real credentials. They only work with AUTH_DEV_MODE. */
export const DEMO_AUTH_TOKEN_PREFIX = "demo-subject:";

export function demoTokenFor(subject: string): string {
  return `${DEMO_AUTH_TOKEN_PREFIX}${subject}`;
}

export function getApiBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
    DEFAULT_API_BASE_URL
  );
}

interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

/**
 * Call the Covo API and return a typed JSON body. Errors are thrown as
 * ApiError with the server's stable code and a message safe to show.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { method = "GET", body, token, signal } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...authHeaders(token),
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      0,
      "network_error",
      "Covo could not reach the server. Check your connection and try again.",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorBody = (payload as ApiErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      errorBody?.code ?? "http_error",
      errorBody?.message ?? "Something went wrong. Please try again.",
      { details: errorBody?.details, requestId: errorBody?.request_id },
    );
  }

  return payload as T;
}

/** Fetch binary content (for example provider photos) with auth headers. */
export async function apiFetchBlob(
  path: string,
  options: { token?: string | null; signal?: AbortSignal } = {},
): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      headers: authHeaders(options.token),
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      0,
      "network_error",
      "Covo could not reach the server. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const errorBody = (payload as ApiErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      errorBody?.code ?? "http_error",
      errorBody?.message ?? "Something went wrong. Please try again.",
      { details: errorBody?.details, requestId: errorBody?.request_id },
    );
  }
  return response.blob();
}

/** Turn any thrown value into a short, safe message for forms. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

/** Map backend invitation error codes to friendlier copy where helpful. */
export function getInvitationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "already_member":
        return "You are already a member of this group.";
      case "invitation_expired":
        return "This invitation link has expired. Ask for a new link.";
      case "invitation_revoked":
        return "This invitation link was revoked by a group admin.";
      case "invitation_already_used":
        return "This invitation link has already been used.";
      case "invitation_not_found":
        return "This invitation link is not valid.";
      case "invitation_not_pending":
        return "This invitation link is no longer active.";
      default:
        return error.message;
    }
  }
  return getErrorMessage(error);
}

/** Only allow same-origin relative paths as post-login redirect targets. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return null;
  }
  return value;
}
