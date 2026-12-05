import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { recordResult, type ResultEventInput, type ResultStatus } from "@/lib/results";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const user = await getSessionUser();
  if (!user?.orgId) {
    return NextResponse.json(
      { ok: false, error: "Sign in as an organiser to record a result." },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    fixtureId?: string;
    submissionId?: string;
    homeScore?: number;
    awayScore?: number;
    status?: ResultStatus;
    penaltyHome?: number | null;
    penaltyAway?: number | null;
    events?: ResultEventInput[];
  };

  if (!body.fixtureId) {
    return NextResponse.json({ ok: false, error: "Missing fixture." }, { status: 400 });
  }

  const result = await recordResult({
    userId: user.id,
    orgId: user.orgId,
    fixtureId: body.fixtureId,
    submissionId: String(body.submissionId ?? ""),
    homeScore: Number(body.homeScore),
    awayScore: Number(body.awayScore),
    status: (body.status ?? "completed") as ResultStatus,
    penaltyHome: body.penaltyHome ?? null,
    penaltyAway: body.penaltyAway ?? null,
    events: body.events ?? [],
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
