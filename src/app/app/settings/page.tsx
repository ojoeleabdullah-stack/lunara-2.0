import Link from "next/link";
import type { Metadata } from "next";
import { requireOrganizer } from "@/lib/auth";
import { logoutEverywhereAction, updateProfileAction } from "@/lib/actions";
import { getOrg } from "@/lib/queries";
import { databaseDialect } from "@/lib/db";
import {
  configIssues,
  otpPreviewEnabled,
  paystackSecret,
  termiiConfig,
} from "@/lib/config";
import { Flash } from "@/components/Flash";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings — LUNARA",
  robots: { index: false, follow: false },
};

export default async function OrgSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireOrganizer();
  const [org, messages] = await Promise.all([getOrg(user.orgId), searchParams]);
  const issues = configIssues();
  const smsReady = Boolean(termiiConfig().apiKey) || otpPreviewEnabled();
  const cardReady = Boolean(paystackSecret());

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/app"
        className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
      >
        ← All competitions
      </Link>

      <div className="mt-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">Organisation</p>
        <h1 className="mt-2 font-display text-5xl leading-none tracking-tight text-bone">
          SETTINGS
        </h1>
        <p className="mt-2 text-sm text-mute">
          The name on your competitions, the phone that signs you in, and the services
          this deployment can use.
        </p>
      </div>

      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <form
            action={updateProfileAction}
            className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
          >
            <h2 className="font-display text-2xl tracking-wide text-bone">Profile</h2>
            <div className="mt-5 grid gap-4">
              <div>
                <label
                  htmlFor="name"
                  className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute"
                >
                  Your name
                </label>
                <input
                  id="name"
                  name="name"
                  defaultValue={user.name ?? ""}
                  required
                  maxLength={80}
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>
              <div>
                <label
                  htmlFor="orgName"
                  className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute"
                >
                  Organisation
                </label>
                <input
                  id="orgName"
                  name="orgName"
                  defaultValue={org?.name ?? user.orgName ?? ""}
                  required
                  maxLength={80}
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Phone
                </label>
                <p className="rounded-xl border border-line bg-ink/50 px-4 py-3 font-mono text-sm text-mute">
                  {user.phone}
                </p>
                <p className="mt-1 text-[11px] text-mute/60">
                  The phone is your identity. It cannot be changed here yet.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                className="rounded-full bg-lime px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
              >
                Save profile
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
            <h2 className="font-display text-2xl tracking-wide text-bone">Sessions</h2>
            <p className="mt-1 text-sm text-mute">
              Signing out everywhere invalidates every device with a LUNARA session for
              this account, including this one.
            </p>
            <form action={logoutEverywhereAction} className="mt-4">
              <button
                type="submit"
                className="rounded-full border border-red/30 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-red hover:bg-red/10"
              >
                Sign out everywhere
              </button>
            </form>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
              Backend status
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Database</dt>
                <dd className="text-right text-bone">
                  {databaseDialect() === "postgres" ? "Postgres" : "PGlite (local)"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">SMS codes</dt>
                <dd className={smsReady ? "text-right text-lime" : "text-right text-amber"}>
                  {smsReady ? "Configured" : "Missing"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Card payments</dt>
                <dd className={cardReady ? "text-right text-lime" : "text-right text-amber"}>
                  {cardReady ? "Configured" : "Transfer / cash only"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Audit trail</dt>
                <dd className="text-right text-bone">On</dd>
              </div>
            </dl>
            <Link
              href="/app/audit"
              className="mt-4 inline-flex text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:underline"
            >
              Open audit log →
            </Link>
          </section>

          {issues.length > 0 && (
            <section className="rounded-2xl border border-amber/20 bg-amber/5 p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber">
                Configuration notes
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-mute">
                {issues.map((issue) => (
                  <li key={issue.key}>
                    <span className="font-mono text-bone/80">{issue.key}</span> —{" "}
                    {issue.message}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">
              Data
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-mute">
              Every write is attributed to a user and kept in the audit trail. Player
              records are private by default and minors are never published without a
              recorded guardian opt-in.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
