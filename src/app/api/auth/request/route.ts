import { NextResponse } from "next/server";
import { phoneOnlyAuth } from "@/lib/config";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { normalisePhone, requestOtp } from "@/lib/otp";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const body = (await request.json().catch(() => ({}))) as { phone?: string };
  const phone = normalisePhone(String(body.phone ?? ""));

  if (phoneOnlyAuth()) {
    if (!phone) {
      return NextResponse.json(
        { ok: false, error: "Invalid phone number." },
        { status: 400 },
      );
    }
    // Deliberately no OTP and no SMS while phone-only mode is active.
    return NextResponse.json({ ok: true, mode: "phone" });
  }

  const result = await requestOtp(String(body.phone ?? ""));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
