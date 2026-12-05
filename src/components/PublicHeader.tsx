import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { Brand } from "./Brand";

export async function PublicHeader() {
  const user = await getSessionUser();

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Brand />
        <nav className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-mute">
          {user?.orgId ? (
            <Link
              href="/app"
              className="rounded-full border border-lime/40 bg-lime/10 px-4 py-2 text-lime hover:bg-lime/20"
            >
              Console
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden px-3 py-2 hover:text-bone sm:inline">
                Sign in
              </Link>
              <Link
                href="/login"
                className="rounded-full bg-lime px-4 py-2 text-ink hover:bg-lime-dim"
              >
                Start free
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
