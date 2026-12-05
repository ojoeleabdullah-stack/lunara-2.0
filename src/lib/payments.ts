import crypto from "node:crypto";
import { paystackFallbackEmail, paystackSecret } from "./config";
import { one, q, tx } from "./db";
import { getFormat } from "./format";
import type { TeamRow, TournamentRow } from "./types";

export type PaymentMethod = "paystack" | "transfer" | "cash";
export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled";

export const PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  label: string;
  description: string;
}> = [
  {
    value: "paystack",
    label: "Card (Paystack)",
    description: "Pay instantly by card. LUNARA confirms it automatically.",
  },
  {
    value: "transfer",
    label: "Bank transfer",
    description: "Transfer to the LUNARA collection account, then your organiser confirms it.",
  },
  {
    value: "cash",
    label: "Cash",
    description: "Hand the fee to your organiser. They confirm it in LUNARA.",
  },
];

export interface PaymentLinkRow {
  id: string;
  tournament_id: string;
  team_id: string;
  token: string;
  created_at: string;
}

export interface PaymentRow {
  id: string;
  tournament_id: string;
  team_id: string;
  link_id: string | null;
  gross_amount: number;
  platform_fee: number;
  net_amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string;
  provider_reference: string | null;
  payer_name: string | null;
  payer_phone: string | null;
  note: string | null;
  created_at: string;
  paid_at: string | null;
  team_name?: string;
}

export interface PaymentContext {
  link: PaymentLinkRow;
  tournament: TournamentRow;
  team: TeamRow;
  org_name: string;
  paid_total: number;
  outstanding: number;
  payments: PaymentRow[];
}

export interface FeeSplit {
  gross: number;
  platformFee: number;
  netAmount: number;
}

export interface PaymentSummary {
  gross: number;
  platformFee: number;
  net: number;
  paidCount: number;
  pendingCount: number;
}

/** The team always pays the advertised fee. LUNARA keeps a slice of the gross. */
export function computeFeeSplit(grossAmount: number, platformFeePercent: number): FeeSplit {
  const gross = Math.max(0, Math.round(grossAmount));
  const percent = Math.max(0, Math.min(100, Number(platformFeePercent) || 0));
  const platformFee = Math.max(0, Math.min(gross, Math.round((gross * percent) / 100)));
  return { gross, platformFee, netAmount: gross - platformFee };
}

function newToken(): string {
  return crypto.randomBytes(18).toString("hex");
}

function newReference(): string {
  return `LUN-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase()}`;
}

export async function ensurePaymentLink(
  tournamentId: string,
  teamId: string,
): Promise<PaymentLinkRow> {
  const existing = await one<PaymentLinkRow>(
    `select id, tournament_id, team_id, token, created_at::text as created_at
     from payment_links where tournament_id = $1 and team_id = $2`,
    [tournamentId, teamId],
  );
  if (existing) return existing;

  const inserted = await one<PaymentLinkRow>(
    `insert into payment_links (tournament_id, team_id, token)
     values ($1,$2,$3)
     on conflict (tournament_id, team_id) do update set token = payment_links.token
     returning id, tournament_id, team_id, token, created_at::text as created_at`,
    [tournamentId, teamId, newToken()],
  );
  return inserted!;
}

export async function ensurePaymentLinks(tournamentId: string): Promise<PaymentLinkRow[]> {
  const teams = await q<{ id: string }>(`select id from teams where tournament_id = $1`, [
    tournamentId,
  ]);
  const links: PaymentLinkRow[] = [];
  for (const team of teams) links.push(await ensurePaymentLink(tournamentId, team.id));
  return links;
}

export async function getPaymentContextByToken(token: string): Promise<PaymentContext | null> {
  const link = await one<PaymentLinkRow>(
    `select id, tournament_id, team_id, token, created_at::text as created_at
     from payment_links where token = $1`,
    [token],
  );
  if (!link) return null;

  const tournament = await one<TournamentRow>(
    `select t.id, t.org_id, t.name, t.slug, t.format, t.config, t.status,
            t.starts_on::text as starts_on, t.ends_on::text as ends_on, t.venue,
            t.entry_fee, t.platform_fee_percent, t.predictions_enabled,
            t.sponsor_name, t.sponsor_logo_url, t.created_by,
            t.created_at::text, t.updated_at::text, o.name as org_name
     from tournaments t join orgs o on o.id = t.org_id
     where t.id = $1`,
    [link.tournament_id],
  );
  if (!tournament) return null;

  const team = await one<TeamRow>(
    `select id, tournament_id, name, short_name, crest_url
     from teams where id = $1 and tournament_id = $2`,
    [link.team_id, link.tournament_id],
  );
  if (!team) return null;

  const paid = await one<{ total: string }>(
    `select coalesce(sum(amount),0)::text as total from fee_ledger
     where tournament_id = $1 and team_id = $2`,
    [link.tournament_id, link.team_id],
  );
  const paidTotal = Number(paid?.total ?? 0);

  const payments = await listPayments(link.tournament_id, link.team_id);

  return {
    link,
    tournament,
    team,
    org_name: tournament.org_name ?? "",
    paid_total: paidTotal,
    outstanding: Math.max(0, tournament.entry_fee - paidTotal),
    payments,
  };
}

export interface PaymentPortalTeam {
  team: TeamRow;
  link: PaymentLinkRow;
  paid: number;
  outstanding: number;
}

export interface PaymentPortal {
  tournament: TournamentRow;
  teams: PaymentPortalTeam[];
}

/** The public "find your team" portal behind a tournament's pay link. */
export async function getPaymentPortal(slug: string): Promise<PaymentPortal | null> {
  const tournament = await one<TournamentRow>(
    `select t.id, t.org_id, t.name, t.slug, t.format, t.config, t.status,
            t.starts_on::text as starts_on, t.ends_on::text as ends_on, t.venue,
            t.entry_fee, t.platform_fee_percent, t.predictions_enabled,
            t.sponsor_name, t.sponsor_logo_url, t.created_by,
            t.created_at::text, t.updated_at::text, o.name as org_name
     from tournaments t join orgs o on o.id = t.org_id
     where t.slug = $1 and t.status <> 'archived'`,
    [slug],
  );
  if (!tournament) return null;

  const teams = await q<TeamRow>(
    `select id, tournament_id, name, short_name, crest_url
     from teams where tournament_id = $1 order by name asc`,
    [tournament.id],
  );
  const links = await ensurePaymentLinks(tournament.id);
  const linkByTeam = new Map(links.map((link) => [link.team_id, link]));
  const paidRows = await q<{ team_id: string; total: string }>(
    `select team_id, coalesce(sum(amount),0)::text as total
     from fee_ledger where tournament_id = $1 group by team_id`,
    [tournament.id],
  );
  const paidByTeam = new Map(paidRows.map((row) => [row.team_id, Number(row.total)]));

  return {
    tournament,
    teams: teams.map((team) => {
      const paid = paidByTeam.get(team.id) ?? 0;
      return {
        team,
        link: linkByTeam.get(team.id)!,
        paid,
        outstanding: Math.max(0, tournament.entry_fee - paid),
      };
    }),
  };
}

export async function getPaymentContextByTeam(
  tournamentId: string,
  teamId: string,
): Promise<PaymentContext | null> {
  const link = await ensurePaymentLink(tournamentId, teamId);
  return getPaymentContextByToken(link.token);
}

export async function listPaymentLinks(tournamentId: string): Promise<PaymentLinkRow[]> {
  return q<PaymentLinkRow>(
    `select id, tournament_id, team_id, token, created_at::text as created_at
     from payment_links where tournament_id = $1 order by created_at asc`,
    [tournamentId],
  );
}

export async function listPayments(
  tournamentId: string,
  teamId?: string,
): Promise<PaymentRow[]> {
  const params: unknown[] = [tournamentId];
  let filter = "";
  if (teamId) {
    filter = " and p.team_id = $2";
    params.push(teamId);
  }
  return q<PaymentRow>(
    `select p.id, p.tournament_id, p.team_id, p.link_id, p.gross_amount,
            p.platform_fee, p.net_amount, p.method, p.status, p.reference,
            p.provider_reference, p.payer_name, p.payer_phone, p.note,
            p.created_at::text as created_at, p.paid_at::text as paid_at,
            t.name as team_name
     from payments p
     join teams t on t.id = p.team_id
     where p.tournament_id = $1${filter}
     order by p.created_at desc
     limit 200`,
    params,
  );
}

export async function getPaymentSummary(tournamentId: string): Promise<PaymentSummary> {
  const row = await one<{
    gross: string;
    fee: string;
    net: string;
    paid_count: string;
    pending_count: string;
  }>(
    `select coalesce(sum(gross_amount),0)::text as gross,
            coalesce(sum(platform_fee),0)::text as fee,
            coalesce(sum(net_amount),0)::text as net,
            count(*) filter (where status = 'paid')::text as paid_count,
            count(*) filter (where status = 'pending')::text as pending_count
     from payments where tournament_id = $1`,
    [tournamentId],
  );
  return {
    gross: Number(row?.gross ?? 0),
    platformFee: Number(row?.fee ?? 0),
    net: Number(row?.net ?? 0),
    paidCount: Number(row?.paid_count ?? 0),
    pendingCount: Number(row?.pending_count ?? 0),
  };
}

export interface CreateIntentInput {
  token: string;
  method: PaymentMethod;
  payerName?: string | null;
  payerPhone?: string | null;
  note?: string | null;
  baseUrl: string;
}

export interface CreateIntentResult {
  ok: boolean;
  error?: string;
  payment?: PaymentRow;
  authorizationUrl?: string;
  context?: PaymentContext;
}

export function paystackEnabled(): boolean {
  return Boolean(paystackSecret());
}

export async function createPaymentIntent(
  input: CreateIntentInput,
): Promise<CreateIntentResult> {
  const context = await getPaymentContextByToken(input.token);
  if (!context) return { ok: false, error: "This payment link is not valid." };
  if (context.outstanding <= 0) {
    return { ok: false, error: `${context.team.name} has already paid in full.`, context };
  }
  if (!["paystack", "transfer", "cash"].includes(input.method)) {
    return { ok: false, error: "Choose a payment method.", context };
  }
  if (input.method === "paystack" && !paystackEnabled()) {
    return {
      ok: false,
      error: "Card payments are not switched on yet. Choose bank transfer or cash.",
      context,
    };
  }

  const split = computeFeeSplit(context.outstanding, context.tournament.platform_fee_percent);
  const reference = newReference();

  const payment = await one<PaymentRow>(
    `insert into payments
       (tournament_id, team_id, link_id, gross_amount, platform_fee, net_amount,
        method, status, reference, payer_name, payer_phone, note)
     values ($1,$2,$3,$4,$5,$6,$7,'pending',$8,$9,$10,$11)
     returning id, tournament_id, team_id, link_id, gross_amount, platform_fee,
               net_amount, method, status, reference, provider_reference,
               payer_name, payer_phone, note, created_at::text as created_at,
               paid_at::text as paid_at`,
    [
      context.tournament.id,
      context.team.id,
      context.link.id,
      split.gross,
      split.platformFee,
      split.netAmount,
      input.method,
      reference,
      input.payerName?.trim() || null,
      input.payerPhone?.trim() || null,
      input.note?.trim() || null,
    ],
  );

  if (!payment) return { ok: false, error: "Could not start the payment.", context };

  if (input.method === "paystack") {
    try {
      const initialized = await initializePaystack(payment, context, input.baseUrl);
      if (!initialized.ok) {
        await q(`update payments set status = 'failed' where id = $1`, [payment.id]);
        return { ok: false, error: initialized.error, context };
      }
      return {
        ok: true,
        payment: { ...payment, provider_reference: initialized.providerReference },
        authorizationUrl: initialized.authorizationUrl,
        context,
      };
    } catch {
      await q(`update payments set status = 'failed' where id = $1`, [payment.id]);
      return { ok: false, error: "Could not reach Paystack. Try again.", context };
    }
  }

  return { ok: true, payment, context };
}

async function initializePaystack(
  payment: PaymentRow,
  context: PaymentContext,
  baseUrl: string,
): Promise<
  | { ok: true; authorizationUrl: string; providerReference: string }
  | { ok: false; error: string }
> {
  const secret = paystackSecret();
  if (!secret) return { ok: false, error: "Paystack is not configured." };

  const callbackUrl = `${baseUrl.replace(/\/$/, "")}/api/payments/verify?reference=${encodeURIComponent(payment.reference)}`;
  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: paystackFallbackEmail(),
      amount: payment.gross_amount * 100,
      reference: payment.reference,
      callback_url: callbackUrl,
      metadata: {
        tournament_id: context.tournament.id,
        team_id: context.team.id,
        team_name: context.team.name,
        payment_id: payment.id,
        lunara_fee: payment.platform_fee,
      },
    }),
  });

  const body = (await response.json().catch(() => null)) as
    | {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; reference?: string };
      }
    | null;

  if (!response.ok || !body?.status || !body.data?.authorization_url) {
    return { ok: false, error: body?.message || "Paystack could not start this payment." };
  }

  const providerReference = body.data.reference ?? payment.reference;
  await q(`update payments set provider_reference = $2 where id = $1`, [
    payment.id,
    providerReference,
  ]);

  return { ok: true, authorizationUrl: body.data.authorization_url, providerReference };
}

export async function verifyPaystackTransaction(
  reference: string,
): Promise<{ ok: boolean; paid: boolean; amount?: number; message?: string }> {
  const secret = paystackSecret();
  if (!secret) return { ok: false, paid: false, message: "Paystack is not configured." };

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
    },
  );
  const body = (await response.json().catch(() => null)) as
    | {
        status?: boolean;
        message?: string;
        data?: { status?: string; amount?: number };
      }
    | null;

  if (!response.ok || !body?.status) {
    return { ok: false, paid: false, message: body?.message || "Could not verify payment." };
  }
  return {
    ok: true,
    paid: body.data?.status === "success",
    amount: body.data?.amount,
    message: body.data?.status,
  };
}

export function verifyPaystackSignature(rawBody: string, signature: string | null): boolean {
  const secret = paystackSecret();
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function getPaymentAmountKobo(reference: string): Promise<number | null> {
  const row = await one<{ gross_amount: number }>(
    `select gross_amount from payments where reference = $1`,
    [reference],
  );
  return row ? Number(row.gross_amount) * 100 : null;
}

export async function getPaymentTokenByReference(reference: string): Promise<string | null> {
  const row = await one<{ token: string }>(
    `select l.token from payments p
     left join payment_links l on l.id = p.link_id
     where p.reference = $1`,
    [reference],
  );
  return row?.token ?? null;
}

export async function markPaymentPaid(
  reference: string,
  providerReference?: string | null,
): Promise<{ ok: boolean; error?: string; payment?: PaymentRow; alreadyPaid?: boolean }> {
  return tx(async (db) => {
    const result = await db.query<PaymentRow>(
      `select p.id, p.tournament_id, p.team_id, p.link_id, p.gross_amount,
              p.platform_fee, p.net_amount, p.method, p.status, p.reference,
              p.provider_reference, p.payer_name, p.payer_phone, p.note,
              p.created_at::text as created_at, p.paid_at::text as paid_at
       from payments p where p.reference = $1 for update of p`,
      [reference],
    );
    const payment = result.rows[0];
    if (!payment) return { ok: false, error: "Payment not found." };
    if (payment.status === "paid") return { ok: true, payment, alreadyPaid: true };
    if (payment.status === "cancelled") {
      return { ok: false, error: "This payment was cancelled." };
    }

    const tournament = await db.query<{ created_by: string; org_id: string }>(
      `select created_by, org_id from tournaments where id = $1`,
      [payment.tournament_id],
    );
    const owner = tournament.rows[0];
    if (!owner) return { ok: false, error: "Tournament not found." };

    await db.query(
      `update payments
       set status = 'paid', paid_at = now(), provider_reference = coalesce($2, provider_reference)
       where id = $1`,
      [payment.id, providerReference ?? null],
    );

    await db.query(
      `insert into fee_ledger
         (tournament_id, team_id, amount, method, reference, note, recorded_by, payment_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        payment.tournament_id,
        payment.team_id,
        payment.gross_amount,
        payment.method,
        payment.reference,
        `LUNARA fee ${payment.platform_fee}; organiser net ${payment.net_amount}`,
        owner.created_by,
        payment.id,
      ],
    );

    await db.query(
      `insert into audit_events (actor_id, org_id, action, entity, entity_id, metadata)
       values (null,$1,'payment.paid','payment',$2,$3::jsonb)`,
      [
        owner.org_id,
        payment.id,
        JSON.stringify({
          reference: payment.reference,
          gross: payment.gross_amount,
          platformFee: payment.platform_fee,
          net: payment.net_amount,
          method: payment.method,
        }),
      ],
    );

    return {
      ok: true,
      payment: { ...payment, status: "paid", provider_reference: providerReference ?? payment.provider_reference },
    };
  });
}

export async function markPaymentFailed(reference: string): Promise<void> {
  await q(`update payments set status = 'failed' where reference = $1 and status = 'pending'`, [
    reference,
  ]);
}

export async function cancelPayment(paymentId: string, tournamentId: string): Promise<boolean> {
  const updated = await one<{ id: string }>(
    `update payments set status = 'cancelled'
     where id = $1 and tournament_id = $2 and status = 'pending'
     returning id`,
    [paymentId, tournamentId],
  );
  return Boolean(updated);
}

/**
 * Record a cash or transfer payment the organiser has already received. This is
 * the same ledger path as Paystack, so every payment carries the LUNARA split.
 */
export async function recordOfflinePayment(input: {
  tournamentId: string;
  teamId: string;
  amount: number;
  method: "cash" | "transfer";
  recordedBy: string;
  note?: string | null;
}): Promise<PaymentRow | null> {
  return tx(async (db) => {
    const tournament = await db.query<{ platform_fee_percent: number; org_id: string }>(
      `select platform_fee_percent, org_id from tournaments where id = $1`,
      [input.tournamentId],
    );
    const row = tournament.rows[0];
    if (!row) return null;

    const split = computeFeeSplit(input.amount, row.platform_fee_percent);
    const link = await db.query<{ id: string }>(
      `insert into payment_links (tournament_id, team_id, token)
       values ($1,$2,$3)
       on conflict (tournament_id, team_id) do update set token = payment_links.token
       returning id`,
      [input.tournamentId, input.teamId, newToken()],
    );
    const reference = newReference();

    const payment = await db.query<PaymentRow>(
      `insert into payments
         (tournament_id, team_id, link_id, gross_amount, platform_fee, net_amount,
          method, status, reference, note, paid_at)
       values ($1,$2,$3,$4,$5,$6,$7,'paid',$8,$9,now())
       returning id, tournament_id, team_id, link_id, gross_amount, platform_fee,
                 net_amount, method, status, reference, provider_reference,
                 payer_name, payer_phone, note, created_at::text as created_at,
                 paid_at::text as paid_at`,
      [
        input.tournamentId,
        input.teamId,
        link.rows[0].id,
        split.gross,
        split.platformFee,
        split.netAmount,
        input.method,
        reference,
        input.note?.trim() || null,
      ],
    );
    const saved = payment.rows[0];
    if (!saved) return null;

    await db.query(
      `insert into fee_ledger
         (tournament_id, team_id, amount, method, reference, note, recorded_by, payment_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        input.tournamentId,
        input.teamId,
        split.gross,
        input.method,
        reference,
        `LUNARA fee ${split.platformFee}; organiser net ${split.netAmount}`,
        input.recordedBy,
        saved.id,
      ],
    );

    await db.query(
      `insert into audit_events (actor_id, org_id, action, entity, entity_id, metadata)
       values ($1,$2,'payment.recorded','payment',$3,$4::jsonb)`,
      [
        input.recordedBy,
        row.org_id,
        saved.id,
        JSON.stringify({
          reference,
          gross: split.gross,
          platformFee: split.platformFee,
          net: split.netAmount,
          method: input.method,
        }),
      ],
    );

    return saved;
  });
}

/** A short, human-readable summary used by WhatsApp and copy links. */
export function paymentShareText(
  tournamentName: string,
  teamName: string,
  amount: number,
  url: string,
): string {
  return `${teamName} — ${tournamentName}. Entry fee ₦${amount.toLocaleString("en-NG")}. Pay securely through LUNARA (card, transfer or cash) here: ${url}`;
}

export function paymentInstructions(context: PaymentContext, baseUrl: string): string {
  const url = `${baseUrl.replace(/\/$/, "")}/pay/${context.link.token}`;
  const lines = [
    `${context.team.name} — ${context.tournament.name}`,
    `Entry fee: ₦${context.outstanding.toLocaleString("en-NG")}`,
    "Pay through LUNARA:",
    url,
  ];
  lines.push("Methods: card (Paystack), bank transfer, or cash to your organiser.");
  lines.push("LUNARA records the payment and the organiser confirms it.");
  return lines.join("\n");
}

export function formatLabelForTournament(format: string): string {
  try {
    return getFormat(format).label;
  } catch {
    return format;
  }
}
