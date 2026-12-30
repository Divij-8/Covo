export interface ApiHealth {
  status: "ok";
  service: string;
  version: string;
  environment: string;
}

export type ApiHealthResult =
  | { ok: true; data: ApiHealth }
  | { ok: false; reason: "unreachable" | "bad_response" };

const DEFAULT_API_BASE_URL = "http://localhost:8000";

/**
 * Fetch backend liveness. Server-side only; returns a typed result instead of
 * throwing so pages can show an honest offline state.
 */
export async function getApiHealth(): Promise<ApiHealthResult> {
  const baseUrl =
    process.env.API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    DEFAULT_API_BASE_URL;

  try {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      return { ok: false, reason: "bad_response" };
    }
    const data = (await response.json()) as Partial<ApiHealth>;
    if (
      data.status !== "ok" ||
      typeof data.service !== "string" ||
      typeof data.version !== "string" ||
      typeof data.environment !== "string"
    ) {
      return { ok: false, reason: "bad_response" };
    }
    return {
      ok: true,
      data: {
        status: "ok",
        service: data.service,
        version: data.version,
        environment: data.environment,
      },
    };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}
