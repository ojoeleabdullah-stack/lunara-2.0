import crypto from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { sessionSecret } from "./config";
import { one } from "./db";
import type { OrgRow, UserRow } from "./types";

const COOKIE_NAME = "lunara_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days: pitch-side re-auth is a failure mode

function secret(): string {
  return sessionSecret();
}

function b64url(value: Buffer | string): string {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function sign(payload: string): string {
  return b64url(crypto.createHmac("sha256", secret()).update(payload).digest());
}

export function createSessionToken(userId: string, sessionVersion: number): string {
  const payload = b64url(
    JSON.stringify({
      sub: userId,
      v: sessionVersion,
      exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS,
    }),
  );
  return `${payload}.${sign(payload)}`;
}

function verifySessionToken(token: string): { sub: string; v: number } | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64").toString("utf8")) as {
      sub?: string;
      v?: number;
      exp?: number;
    };
    if (!parsed.sub || typeof parsed.v !== "number" || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { sub: parsed.sub, v: parsed.v };
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string, sessionVersion: number): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, createSessionToken(userId, sessionVersion), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export interface SessionUser extends UserRow {
  orgId: string | null;
  orgName: string | null;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const parsed = verifySessionToken(token);
  if (!parsed) return null;

  const user = await one<UserRow>(
    `select id, phone, name, role, session_version, created_at::text
     from users where id = $1`,
    [parsed.sub],
  );
  if (!user || user.session_version !== parsed.v) return null;

  const org = await one<OrgRow>(
    `select id, owner_id, name, kind, created_at::text
     from orgs where owner_id = $1 order by created_at asc limit 1`,
    [user.id],
  );

  return {
    ...user,
    orgId: org?.id ?? null,
    orgName: org?.name ?? null,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const { redirect } = await import("next/navigation");
    return redirect("/login");
  }
  return user;
}

export async function requireOrganizer(): Promise<SessionUser & { orgId: string }> {
  const user = await requireUser();
  if (user.role !== "organizer" && user.role !== "admin") {
    const { redirect } = await import("next/navigation");
    redirect("/");
  }
  if (!user.orgId) {
    const { redirect } = await import("next/navigation");
    redirect("/login?error=no-organisation");
  }
  return user as SessionUser & { orgId: string };
}

export function displayName(user: Pick<SessionUser, "name" | "phone">): string {
  return user.name?.trim() || user.phone;
}
