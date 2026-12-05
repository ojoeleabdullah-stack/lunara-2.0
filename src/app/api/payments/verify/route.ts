import { NextResponse } from "next/server";
import {
  getPaymentAmountKobo,
  getPaymentTokenByReference,
  markPaymentFailed,
  markPaymentPaid,
  verifyPaystackTransaction,
} from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? "";
  const token = reference ? await getPaymentTokenByReference(reference) : null;
  const target = token ? `/pay/${token}` : "/";

  if (!reference) {
    return NextResponse.redirect(new URL(`${target}?error=Missing%20payment%20reference.`, url), 303);
  }

  const verified = await verifyPaystackTransaction(reference);
  const expectedKobo = await getPaymentAmountKobo(reference);
  const amountMatches =
    expectedKobo === null || verified.amount === undefined || verified.amount === expectedKobo;

  if (!verified.ok || !verified.paid || !amountMatches) {
    await markPaymentFailed(reference);
    return NextResponse.redirect(
      new URL(
        `${target}?error=${encodeURIComponent(
          !amountMatches
            ? "The amount received did not match the entry fee."
            : verified.message ?? "Payment was not completed.",
        )}`,
        url,
      ),
      303,
    );
  }

  const result = await markPaymentPaid(reference);
  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`${target}?error=${encodeURIComponent(result.error ?? "Could not record payment.")}`, url),
      303,
    );
  }

  return NextResponse.redirect(new URL(`${target}?ok=paid`, url), 303);
}
