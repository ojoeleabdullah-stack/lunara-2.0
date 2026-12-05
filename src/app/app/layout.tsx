import type { Metadata } from "next";
import { requireOrganizer } from "@/lib/auth";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Console — LUNARA",
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOrganizer();

  return (
    <div className="min-h-screen">
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-9">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-[10px] uppercase tracking-[0.16em] text-mute/50 sm:px-6">
        LUNARA · Pilot · Every write is attributed and timestamped
      </footer>
    </div>
  );
}
