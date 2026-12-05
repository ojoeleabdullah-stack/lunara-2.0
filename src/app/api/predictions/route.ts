import { NextResponse } from "next/server";
import { one, q } from "@/lib/db";
import { getSessionUser, setSessionCookie } from "@/lib/auth";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { normalisePhone } from "@/lib/otp";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const body = (await request.json().catch(() => ({}))) as {
    fixtureId?: string;
    name?: string;
    phone?: string;
    homeScore?: number;
    awayScore?: number;
  };

  const fixtureId = String(body.fixtureId ?? "");
  const homeScore = Number(body.homeScore);
  const awayScore = Number(body.awayScore);

  if (!fixtureId) {
    return NextResponse.json({ ok: false, error: "Missing fixture." }, { status: 400 });
  }
  if (
    !Number.isInteger(homeScore) ||
    !Number.isInteger(awayScore) ||
    homeScore < 0 ||
    awayScore < 0 ||
    homeScore > 99 ||
    awayScore > 99
  ) {
    return NextResponse.json({ ok: false, error: "Enter a valid score." }, { status: 400 });
  }

  const fixture = await one<{
    id: string;
    kickoff_at: string | null;
    status: string;
    home_team_id: string | null;
    away_team_id: string | null;
    predictions_enabled: boolean;
    tournament_id: string;
    tournament_status: string;
  }>(
    `select f.id, f.kickoff_at::text as kickoff_at, f.status,
            f.home_team_id, f.away_team_id,
            t.predictions_enabled, t.id as tournament_id, t.status as tournament_status
     from fixtures f join tournaments t on t.id = f.tournament_id
     where f.id = $1`,
    [fixtureId],
  );

  if (!fixture) {
    return NextResponse.json({ ok: false, error: "Match not found." }, { status: 404 });
  }
  if (!fixture.predictions_enabled) {
    return NextResponse.json(
      { ok: false, error: "Predictions are off for this tournament." },
      { status: 400 },
    );
  }
  if (fixture.status !== "scheduled") {
    return NextResponse.json({ ok: false, error: "Predictions are closed for this match." }, { status: 400 });
  }
  if (!fixture.kickoff_at || new Date(fixture.kickoff_at).getTime() <= Date.now()) {
    return NextResponse.json({ ok: false, error: "Predictions lock at kickoff." }, { status: 400 });
  }
  if (!fixture.home_team_id || !fixture.away_team_id) {
    return NextResponse.json({ ok: false, error: "Both teams must be known first." }, { status: 400 });
  }

  let user = await getSessionUser();
  if (!user) {
    const phone = normalisePhone(String(body.phone ?? ""));
    if (!phone) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid Nigerian phone number." },
        { status: 400 },
      );
    }

    const existing = await one<{
      id: string;
      phone: string;
      name: string | null;
      role: "organizer" | "fan" | "scout" | "admin";
      session_version: number;
    }>(
      `select id, phone, name, role, session_version from users where phone = $1`,
      [phone],
    );

    if (existing) {
      user = {
        ...existing,
        created_at: "",
        orgId: null,
        orgName: null,
      };
    } else {
      const name = String(body.name ?? "").trim().slice(0, 60) || "Fan";
      const created = await one<{
        id: string;
        phone: string;
        name: string | null;
        role: "fan";
        session_version: number;
      }>(
        `insert into users (phone, name, role) values ($1,$2,'fan')
         returning id, phone, name, role, session_version`,
        [phone, name],
      );
      if (!created) {
        return NextResponse.json({ ok: false, error: "Could not create a fan account." }, { status: 500 });
      }
      user = { ...created, created_at: "", orgId: null, orgName: null };
    }
    await setSessionCookie(user.id, user.session_version);

    const recent = await one<{ count: string }>(
      `select count(*)::text as count from predictions p
       join users u on u.id = p.user_id
       where u.phone = $1 and p.created_at > now() - interval '1 minute'`,
      [user.phone],
    );
    if (Number(recent?.count ?? 0) >= 10) {
      return NextResponse.json(
        { ok: false, error: "Too many predictions in a row. Take a breath." },
        { status: 429 },
      );
    }
  }

  await q(
    `insert into predictions (fixture_id, user_id, home_score, away_score)
     values ($1,$2,$3,$4)
     on conflict (fixture_id, user_id) do update
       set home_score = excluded.home_score,
           away_score = excluded.away_score,
           updated_at = now()`,
    [fixtureId, user.id, homeScore, awayScore],
  );

  const rankRow = await one<{ rank: string }>(
    `select count(*)::text as rank from (
       select p.user_id, coalesce(sum(p.points), 0) as pts
       from predictions p
       join fixtures f on f.id = p.fixture_id
       where f.tournament_id = $1 and p.points is not null
       group by p.user_id
     ) scores
     where scores.pts > coalesce((
       select sum(p2.points) from predictions p2
       join fixtures f2 on f2.id = p2.fixture_id
       where f2.tournament_id = $1 and p2.user_id = $2 and p2.points is not null
     ), 0)`,
    [fixture.tournament_id, user.id],
  );

  return NextResponse.json({
    ok: true,
    rank: Number(rankRow?.rank ?? 0) + 1,
    lockAt: fixture.kickoff_at,
  });
}
