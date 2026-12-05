import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { getFeaturedTournament } from "@/lib/queries";
import { PublicHeader } from "@/components/PublicHeader";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, featured] = await Promise.all([getSessionUser(), getFeaturedTournament()]);

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <main>
        <section className="relative overflow-hidden border-b border-line">
          <div className="pitch-grid absolute inset-0 opacity-60" />
          <div className="absolute -right-24 top-0 h-80 w-80 rounded-full bg-lime/10 blur-3xl" />
          <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-24">
            <div className="rise">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                For Nigerian grassroots football
              </div>
              <h1 className="text-balance font-display text-6xl leading-[0.9] tracking-tight text-bone sm:text-7xl lg:text-8xl">
                EVERY LOCAL CUP DESERVES A <span className="text-lime">RECORD.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-mute sm:text-lg">
                LUNARA replaces the WhatsApp group, the paper register and one person&apos;s
                memory with a single shared record. Build the fixtures, record the result
                at the pitch, and the public page stays correct by itself.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href={user?.orgId ? "/app" : "/login"}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-lime-dim"
                >
                  {user?.orgId ? "Go to console" : "Start a competition"}{" "}
                  <span aria-hidden>→</span>
                </Link>
                <Link
                  href="#loop"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-line bg-panel px-6 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-bone transition hover:border-lime/40"
                >
                  See how it works
                </Link>
              </div>
              <p className="mt-4 text-xs uppercase tracking-[0.16em] text-mute/70">
                No download. Works on a cheap Android and a patchy network.
              </p>
            </div>

            <div className="relative mx-auto w-full max-w-md">
              <div className="absolute -left-4 top-8 hidden w-40 rotate-[-6deg] rounded-xl border border-line bg-panel/90 p-3 text-[10px] text-mute shadow-2xl sm:block">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-lime">Full time</p>
                <p className="mt-1 font-semibold text-bone">Sabo Tigers 0 – 3 Iwaya Kings</p>
                <p className="mt-1">Table updated · 4 sec ago</p>
              </div>

              <div className="relative rotate-[-1.5deg] overflow-hidden rounded-3xl border border-line bg-panel shadow-2xl">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime">
                      Lekki Estate Cup
                    </p>
                    <p className="mt-0.5 text-xs text-mute">Quarter-final · 2nd half</p>
                  </div>
                  <StatusBadge status="live">Live</StatusBadge>
                </div>

                <div className="px-5 py-6">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="mb-3 grid h-10 w-10 place-items-center rounded-full border border-lime/30 bg-lime/10 font-display text-sm text-lime">
                        YR
                      </div>
                      <p className="font-display text-xl leading-tight tracking-wide">YABA ROVERS</p>
                    </div>
                    <div className="text-center">
                      <p className="font-display text-5xl tracking-wider text-bone">2–1</p>
                      <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-mute">78&apos;</p>
                    </div>
                    <div className="flex-1 text-right">
                      <div className="mb-3 ml-auto grid h-10 w-10 place-items-center rounded-full border border-line bg-panel-2 font-display text-sm text-mute">
                        AU
                      </div>
                      <p className="font-display text-xl leading-tight tracking-wide">AKOKA UNITED</p>
                    </div>
                  </div>

                  <div className="mt-7 space-y-2 border-t border-line pt-4 text-xs text-mute">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                      <span className="text-bone">Chidi Okafor</span>
                      <span>34&apos; · goal</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber" />
                      <span className="text-bone">Tunde Adeyemi</span>
                      <span>61&apos; · goal</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                      <span className="text-bone">Emeka Eze</span>
                      <span>74&apos; · goal</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-line bg-ink/40 px-5 py-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-mute">
                    Public page · updated from the pitch
                  </p>
                </div>
              </div>

              <div className="absolute -bottom-6 right-2 hidden w-48 rotate-[3deg] rounded-xl border border-line bg-panel-2 p-3 shadow-2xl sm:block">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-mute">Group A</p>
                <div className="mt-2 space-y-1 text-[10px]">
                  <div className="flex justify-between text-bone"><span>1. Yaba Rovers</span><span className="text-lime">7</span></div>
                  <div className="flex justify-between text-bone"><span>2. Akoka Utd</span><span>5</span></div>
                  <div className="flex justify-between text-mute"><span>3. Bariga FC</span><span>3</span></div>
                  <div className="flex justify-between text-mute"><span>4. Sabo Tigers</span><span>1</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                number: "01",
                title: "Fixtures, not guesswork",
                body: "The full schedule is generated in one tap, with byes, home and away, and matchday dates. No more arguing about who plays who.",
              },
              {
                number: "02",
                title: "The result is the record",
                body: "Enter the score at the pitch. The table, the bracket, the top scorers and the public page all derive from that one action.",
              },
              {
                number: "03",
                title: "A page worth sharing",
                body: "Send one link to the WhatsApp group. Fans follow the table and predict the next result without downloading anything.",
              },
            ].map((card) => (
              <article key={card.number} className="rounded-2xl border border-line bg-panel p-6">
                <p className="font-display text-3xl text-lime/40">{card.number}</p>
                <h2 className="mt-4 font-display text-2xl tracking-wide text-bone">{card.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-mute">{card.body}</p>
              </article>
            ))}
          </div>
        </section>

        {featured && (
          <section className="border-y border-line bg-panel/40">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">
                  Live on LUNARA
                </p>
                <h2 className="mt-2 font-display text-3xl tracking-wide text-bone">
                  {featured.name}
                </h2>
                <p className="mt-1 text-sm text-mute">
                  {featured.org_name} · {featured.venue ?? "Venue TBC"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={featured.status} />
                <Link
                  href={`/t/${featured.slug}`}
                  className="rounded-full border border-lime/40 bg-lime/10 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-lime hover:bg-lime/20"
                >
                  Open the page →
                </Link>
              </div>
            </div>
          </section>
        )}

        <section id="loop" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="grid gap-12 lg:grid-cols-[.85fr_1.15fr]">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">
                The loop
              </p>
              <h2 className="mt-3 font-display text-4xl leading-[0.95] tracking-tight text-bone">
                ONE ACTION AT THE PITCH. EVERYTHING ELSE FOLLOWS.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-mute">
                The organiser does the thing they already do — records the score. LUNARA
                does the admin that used to take the rest of the evening.
              </p>
            </div>
            <ol className="space-y-3">
              {[
                ["Create the competition", "Name, format, dates, venue and entry fee. The public page exists before a team registers."],
                ["Add teams and paste squads", "One name per line. Twenty players in under two minutes, no typing each record."],
                ["Generate the fixtures", "League or knockout. Byes, home and away, matchday dates and kickoff times."],
                ["Record at the pitch", "Score, scorers, cards. Works when the network drops and syncs when it comes back."],
                ["Share one link", "The table, bracket and top scorers are already correct. Send it to the group."],
              ].map(([title, body], index) => (
                <li key={title} className="flex gap-4 rounded-2xl border border-line bg-panel p-4">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-lime/30 bg-lime/10 font-display text-sm text-lime">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold text-bone">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-mute">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mute">For the organiser</p>
              <p className="mt-2 text-sm leading-relaxed text-bone/80">
                A dispute becomes a timestamp. A fee becomes a receipt. A table becomes a
                page you can send.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mute">For the fan</p>
              <p className="mt-2 text-sm leading-relaxed text-bone/80">
                Follow the local competition, see the table, predict the next score and
                climb the leaderboard.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mute">For the next generation</p>
              <p className="mt-2 text-sm leading-relaxed text-bone/80">
                Every match produces a real record of who played, who scored and who was
                worth watching again.
              </p>
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden border-t border-line">
          <div className="pitch-grid absolute inset-0 opacity-50" />
          <div className="relative mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-4xl tracking-tight text-bone">
                RUN THE TOURNAMENT. PUBLISH THE RESULTS.
              </h2>
              <p className="mt-2 text-sm text-mute">
                Create the competition, add your teams, and publish a page the whole
                community can follow.
              </p>
            </div>
            <Link
              href={user?.orgId ? "/app" : "/login"}
              className="shrink-0 rounded-full bg-lime px-6 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
            >
              {user?.orgId ? "Open the console" : "Create your competition"} →
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>LUNARA · One record for grassroots football.</p>
          <p className="text-mute/60">
            Pilot build · Lagos, Nigeria · Data handled under the NDPA 2023
          </p>
        </div>
      </footer>
    </div>
  );
}
