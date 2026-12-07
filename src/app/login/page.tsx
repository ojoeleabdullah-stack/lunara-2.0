import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { phoneOnlyAuth } from "@/lib/config";
import { Brand } from "@/components/Brand";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in — LUNARA",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getSessionUser();
  if (user?.orgId) redirect("/app");

  const params = await searchParams;
  const phoneOnly = phoneOnlyAuth();

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden border-r border-line p-10 lg:flex lg:flex-col lg:justify-between">
        <div className="pitch-grid absolute inset-0 opacity-70" />
        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-lime/10 blur-3xl" />

        <div className="relative">
          <Brand />
        </div>

        <div className="relative max-w-md">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-lime">
            The organiser console
          </p>
          <h1 className="font-display text-5xl leading-[0.95] tracking-tight text-bone xl:text-6xl">
            THE TABLE SHOULD NOT LIVE IN ONE PERSON&apos;S MEMORY.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-mute">
            Build the fixtures, record the result at the pitch, and let the public page
            update itself. One record for the whole competition.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-bone/80">
            {[
              "Fixtures generated in one tap",
              "Results in under 30 seconds on 3G",
              "A shareable page for WhatsApp",
              "Fees recorded with a name and a timestamp",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="grid h-5 w-5 place-items-center rounded-full border border-lime/40 text-[10px] text-lime">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs uppercase tracking-[0.18em] text-mute/60">
          Built for Nigerian grassroots football
        </p>
      </section>

      <section className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-10 flex items-center justify-between lg:hidden">
            <Brand />
            <Link href="/" className="text-xs font-semibold uppercase tracking-[0.12em] text-mute hover:text-bone">
              Home
            </Link>
          </div>

          <div className="mb-8">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-lime">
              Sign in
            </p>
            <h2 className="font-display text-4xl tracking-tight text-bone">
              RUN THE TOURNAMENT.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-mute">
              {phoneOnly
                ? "Enter your phone number to open your console. First time here? We create your organisation and your first workspace."
                : "Phone number and a one-time code. First time here? We create your organisation and your first workspace after you verify."}
            </p>
          </div>

          {params.error === "no-organisation" && (
            <p className="mb-4 rounded-lg border border-amber/30 bg-amber/10 px-3 py-2 text-sm text-amber">
              That account has no organisation yet. Sign in again to create one.
            </p>
          )}

          <LoginForm phoneOnly={phoneOnly} />
        </div>
      </section>
    </main>
  );
}
