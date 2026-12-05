import { NextResponse } from "next/server";
import { configIssues, otpPreviewEnabled, paystackSecret, termiiConfig } from "@/lib/config";
import { pingDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const database = await pingDatabase();
  const issues = configIssues();
  const blocking = issues.filter((issue) => issue.severity === "error");
  const ok = database.ok && blocking.length === 0;

  return NextResponse.json(
    {
      ok,
      time: new Date().toISOString(),
      database,
      services: {
        sms: Boolean(termiiConfig().apiKey),
        otpPreview: otpPreviewEnabled(),
        paystack: Boolean(paystackSecret()),
      },
      issues,
    },
    { status: ok ? 200 : 503 },
  );
}
