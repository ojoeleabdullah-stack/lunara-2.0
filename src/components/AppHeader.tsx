import Link from "next/link";
import { logoutAction } from "@/lib/actions";
import { displayName, type SessionUser } from "@/lib/auth";
import { Brand } from "./Brand";

export function AppHeader({ user }: { user: SessionUser }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Brand href="/app" />
          <span className="hidden h-5 w-px bg-line sm:block" />
          <span className="hidden truncate text-xs uppercase tracking-[0.14em] text-mute sm:block">
            {user.orgName ?? "Organiser"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/app/audit"
            className="hidden px-2 text-xs font-semibold uppercase tracking-[0.12em] text-mute hover:text-bone lg:inline"
          >
            Audit
          </Link>
          <Link
            href="/app/settings"
            className="hidden px-2 text-xs font-semibold uppercase tracking-[0.12em] text-mute hover:text-bone sm:inline"
          >
            Settings
          </Link>
          <Link
            href="/app/new"
            className="hidden rounded-full border border-lime/40 bg-lime/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-lime hover:bg-lime/20 sm:inline-flex"
          >
            + Tournament
          </Link>
          <span className="hidden max-w-[140px] truncate rounded-full border border-line bg-panel px-3 py-1.5 text-xs text-mute md:inline">
            {displayName(user)}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-mute hover:border-red/40 hover:text-red"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
