import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { phoneOnlyAuth } from "@/lib/config";
import { one, q } from "@/lib/db";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { normalisePhone, verifyOtp } from "@/lib/otp";
import type { UserRow } from "@/lib/types";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const body = (await request.json().catch(() => ({}))) as {
    phone?: string;
    code?: string;
    name?: string;
    orgName?: string;
  };

  const phone = normalisePhone(String(body.phone ?? ""));
  if (!phone) {
    return NextResponse.json({ ok: false, error: "Invalid phone number." }, { status: 400 });
  }

  const phoneOnly = phoneOnlyAuth();

  if (!phoneOnly) {
    const verified = await verifyOtp(phone, String(body.code ?? ""));
    if (!verified.ok) {
      return NextResponse.json(verified, { status: 400 });
    }
  }

  const name = String(body.name ?? "").trim().slice(0, 80) || null;
  const orgName = String(body.orgName ?? "").trim().slice(0, 80) || null;

  let user = await one<UserRow>(
    `select id, phone, name, role, session_version, created_at::text
     from users where phone = $1`,
    [phone],
  );
  let created = false;

  if (!user) {
    user = await one<UserRow>(
      `insert into users (phone, name, role) values ($1,$2,'organizer')
       returning id, phone, name, role, session_version, created_at::text`,
      [phone, name || "Organizer"],
    );
    created = true;
  } else {
    user = await one<UserRow>(
      `update users
       set name = coalesce($2, name),
           role = case when role = 'fan' then 'organizer' else role end
       where id = $1
       returning id, phone, name, role, session_version, created_at::text`,
      [user.id, name],
    );
  }

  if (!user) {
    return NextResponse.json({ ok: false, error: "Could not create the account." }, { status: 500 });
  }

  const existingOrg = await one<{ id: string }>(
    `select id from orgs where owner_id = $1 order by created_at asc limit 1`,
    [user.id],
  );

  let orgId = existingOrg?.id ?? null;
  if (!orgId) {
    const org = await one<{ id: string }>(
      `insert into orgs (owner_id, name, kind) values ($1,$2,'organizer') returning id`,
      [user.id, orgName || `${user.name ?? "My"} Organisation`],
    );
    orgId = org?.id ?? null;
  }

  if (orgId) {
    await q(
      `insert into audit_events (actor_id, org_id, action, entity, entity_id, metadata)
       values ($1::uuid,$2::uuid,$3,'user',$1::text,$4::jsonb)`,
      [
        user.id,
        orgId,
        created
          ? "auth.signup"
          : phoneOnly
            ? "auth.phone_login"
            : "auth.login",
        JSON.stringify(phoneOnly ? { phone, mode: "phone_only" } : { phone }),
      ],
    );
  }

  await setSessionCookie(user.id, user.session_version);
  return NextResponse.json({ ok: true, redirect: "/app" });
}
