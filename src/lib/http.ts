import { appUrl } from "./config";

/**
 * Browser POSTs from another site should never mutate a LUNARA session. We
 * reject a mismatched Origin when one is present; the routes still require a
 * valid session or OTP where relevant, so non-browser clients are not trusted
 * by origin alone.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // ignore malformed request URLs
  }
  allowed.add(appUrl());
  return allowed.has(origin.replace(/\/$/, ""));
}

export function crossOriginResponse(): Response {
  return Response.json(
    { ok: false, error: "This request came from another site." },
    { status: 403 },
  );
}

export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip");
}
