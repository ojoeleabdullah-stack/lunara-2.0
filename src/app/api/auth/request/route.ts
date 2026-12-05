import { NextResponse } from "next/server";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { requestOtp } from "@/lib/otp";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const body = (await request.json().catch(() => ({}))) as { phone?: string };
  const result = await requestOtp(String(body.phone ?? ""));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
