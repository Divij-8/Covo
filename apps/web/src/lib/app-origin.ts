const DEFAULT_APP_ORIGIN = "http://localhost:3000";

function firstHeaderValue(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const first = value.split(",")[0]?.trim();
  return first || null;
}

/**
 * Normalize a public app URL. Wildcard bind addresses such as 0.0.0.0 are
 * never valid browser origins, so they map to localhost for local development.
 */
export function normalizeAppOrigin(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) {
    return null;
  }
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (url.hostname === "0.0.0.0" || url.hostname === "[::]" || url.hostname === "::") {
      url.hostname = "localhost";
    }
    return url.origin;
  } catch {
    return null;
  }
}

/** Configured canonical origin (APP_ORIGIN or NEXT_PUBLIC_APP_ORIGIN). */
export function getConfiguredAppOrigin(): string | null {
  return (
    normalizeAppOrigin(process.env.APP_ORIGIN) ??
    normalizeAppOrigin(process.env.NEXT_PUBLIC_APP_ORIGIN)
  );
}

/**
 * Resolve the public origin for server redirects. Prefer the configured
 * canonical origin, then the forwarded Host headers, then the request URL.
 */
export function resolveRequestOrigin(request: Request): string {
  const configured = getConfiguredAppOrigin();
  if (configured) {
    return configured;
  }

  const host =
    firstHeaderValue(request.headers.get("x-forwarded-host")) ??
    firstHeaderValue(request.headers.get("host"));
  if (host) {
    const forwardedProto = firstHeaderValue(request.headers.get("x-forwarded-proto"));
    let requestProtocol = "http:";
    try {
      requestProtocol = new URL(request.url).protocol;
    } catch {
      // Keep the http default when the request URL is malformed.
    }
    const protocol =
      forwardedProto === "https" || forwardedProto === "http"
        ? `${forwardedProto}:`
        : requestProtocol;
    const fromHeaders = normalizeAppOrigin(`${protocol}//${host}`);
    if (fromHeaders) {
      return fromHeaders;
    }
  }

  return normalizeAppOrigin(request.url) ?? DEFAULT_APP_ORIGIN;
}

/** Resolve the public origin in the browser for redirect and callback URLs. */
export function resolveClientAppOrigin(locationOrigin?: string | null): string {
  return (
    getConfiguredAppOrigin() ??
    normalizeAppOrigin(locationOrigin) ??
    DEFAULT_APP_ORIGIN
  );
}
