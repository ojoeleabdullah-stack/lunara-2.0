import { NextResponse } from "next/server";
import { crossOriginResponse, isSameOrigin } from "@/lib/http";
import { createPaymentIntent, type PaymentMethod } from "@/lib/payments";

export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return crossOriginResponse();

  const form = await request.formData();
  const token = String(form.get("token") ?? "");
  const method = String(form.get("method") ?? "") as PaymentMethod;
  const payerName = String(form.get("payerName") ?? "").trim() || null;
  const payerPhone = String(form.get("payerPhone") ?? "").trim() || null;
  const note = String(form.get("note") ?? "").trim() || null;

  if (!token) {
    return redirectTo(request, "/pay?error=Missing%20payment%20link.");
  }

  const result = await createPaymentIntent({
    token,
    method,
    payerName,
    payerPhone,
    note,
    baseUrl: new URL(request.url).origin,
  });

  if (!result.ok) {
    return redirectTo(
      request,
      `/pay/${encodeURIComponent(token)}?error=${encodeURIComponent(result.error ?? "Could not start the payment.")}`,
    );
  }

  if (result.authorizationUrl) {
    return NextResponse.redirect(result.authorizationUrl, 303);
  }

  return redirectTo(
    request,
    `/pay/${encodeURIComponent(token)}?ok=started&ref=${encodeURIComponent(result.payment?.reference ?? "")}`,
  );
}
