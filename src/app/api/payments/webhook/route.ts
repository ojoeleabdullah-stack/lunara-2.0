import {
  getPaymentAmountKobo,
  markPaymentPaid,
  verifyPaystackSignature,
} from "@/lib/payments";

export const dynamic = "force-dynamic";

interface PaystackEvent {
  event?: string;
  data?: {
    reference?: string;
    status?: string;
    amount?: number;
  };
}

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyPaystackSignature(raw, signature)) {
    return Response.json({ ok: false, error: "Invalid signature." }, { status: 401 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(raw) as PaystackEvent;
  } catch {
    return Response.json({ ok: false, error: "Invalid payload." }, { status: 400 });
  }

  if (event.event !== "charge.success") {
    return Response.json({ ok: true, ignored: event.event ?? "unknown" });
  }

  const reference = event.data?.reference;
  if (!reference) {
    return Response.json({ ok: false, error: "Missing reference." }, { status: 400 });
  }

  const expectedKobo = await getPaymentAmountKobo(reference);
  if (expectedKobo !== null && event.data?.amount !== expectedKobo) {
    return Response.json({ ok: false, error: "Amount mismatch." }, { status: 400 });
  }

  const result = await markPaymentPaid(reference, reference);
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: 400 });
  }

  return Response.json({ ok: true });
}
