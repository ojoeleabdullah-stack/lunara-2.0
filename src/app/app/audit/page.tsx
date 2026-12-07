import Link from "next/link";
import type { Metadata } from "next";
import { requireOrganizer } from "@/lib/auth";
import { listAuditEvents } from "@/lib/queries";
import { formatDate } from "@/lib/format-utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audit log — LUNARA",
  robots: { index: false, follow: false },
};

const ACTION_LABELS: Record<string, string> = {
  "auth.signup": "Account created",
  "auth.login": "Signed in",
  "auth.phone_login": "Signed in (phone only)",
  "profile.updated": "Profile updated",
  "tournament.created": "Tournament created",
  "tournament.updated": "Tournament updated",
  "tournament.status": "Status changed",
  "tournament.deleted": "Draft deleted",
  "teams.added": "Teams added",
  "team.updated": "Team updated",
  "team.removed": "Team removed",
  "squad.pasted": "Squad added",
  "registration.removed": "Player removed",
  "fixtures.generated": "Fixtures generated",
  "fixture.created": "Fixture created",
  "fixture.deleted": "Fixture deleted",
  "fixture.rescheduled": "Fixture rescheduled",
  "result.recorded": "Result recorded",
  "fee.marked": "Fee recorded",
  "payment.recorded": "Payment recorded",
  "payment.paid": "Payment confirmed",
  "payment.confirmed": "Payment confirmed",
  "payment.cancelled": "Payment cancelled",
  "payment_links.ensured": "Payment links created",
};

function label(action: string): string {
  return ACTION_LABELS[action] ?? action.replace(/[._]/g, " ");
}

function summarise(metadata: Record<string, unknown>): string {
  const ignored = new Set(["tournamentId", "reference"]);
  const parts: string[] = [];
  for (const [key, value] of Object.entries(metadata ?? {})) {
    if (ignored.has(key) || value === null || value === undefined || value === "") continue;
    if (typeof value === "object") continue;
    parts.push(`${key}: ${String(value)}`);
    if (parts.length === 4) break;
  }
  return parts.join(" · ");
}

export default async function AuditPage() {
  const user = await requireOrganizer();
  const events = await listAuditEvents(user.orgId, 200);

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/app"
        className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
      >
        ← All competitions
      </Link>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">
            Accountability
          </p>
          <h1 className="mt-2 font-display text-5xl leading-none tracking-tight text-bone">
            AUDIT LOG
          </h1>
          <p className="mt-2 text-sm text-mute">
            Every write in this organisation, with the person and the time attached.
          </p>
        </div>
        <Link
          href="/app/settings"
          className="inline-flex shrink-0 rounded-full border border-line px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-lime/40 hover:text-lime"
        >
          Organisation settings
        </Link>
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
          <h2 className="font-display text-2xl tracking-wide text-bone">Recent activity</h2>
          <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
            {events.length} record{events.length === 1 ? "" : "s"}
          </span>
        </div>

        {events.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-mute">
            Nothing recorded yet. Creating a tournament is the first entry.
          </p>
        ) : (
          <ol className="divide-y divide-line/60">
            {events.map((event) => (
              <li key={event.id} className="px-4 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-bone">{label(event.action)}</p>
                  <p className="text-[10px] uppercase tracking-[0.1em] text-mute">
                    {formatDate(event.created_at, {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <p className="mt-1 text-xs text-mute">
                  {event.actor_name ?? event.actor_phone ?? "System"} ·{" "}
                  <span className="font-mono text-[10px]">{event.entity}</span>
                  {event.entity_id ? (
                    <span className="font-mono text-[10px] text-mute/60">
                      {" "}
                      {event.entity_id.slice(0, 8)}…
                    </span>
                  ) : null}
                </p>
                {summarise(event.metadata) && (
                  <p className="mt-1 text-[11px] text-mute/60">{summarise(event.metadata)}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
