import crypto from "node:crypto";
import { otpPreviewEnabled, sessionSecret, termiiConfig } from "./config";
import { one, q } from "./db";

const CODE_TTL_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_CODES_PER_WINDOW = 5;
const MAX_ATTEMPTS = 5;

export function normalisePhone(raw: string): string | null {
  let value = String(raw ?? "").replace(/[^\d+]/g, "");
  if (value.startsWith("+234")) value = `0${value.slice(4)}`;
  else if (value.startsWith("234")) value = `0${value.slice(3)}`;
  if (/^0(70|71|80|81|90|91)\d{8}$/.test(value)) return value;
  return null;
}

function hashCode(phone: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${phone}:${code}:${sessionSecret()}`)
    .digest("hex");
}

async function sendSms(phone: string, code: string): Promise<void> {
  const { apiKey, sender } = termiiConfig();
  if (!apiKey) throw new Error("SMS delivery is not configured.");

  const response = await fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      to: phone,
      from: sender,
      sms: `Your LUNARA code is ${code}. It expires in ${CODE_TTL_MINUTES} minutes. Never share it.`,
      type: "plain",
      channel: "generic",
    }),
  });

  if (!response.ok) {
    throw new Error("Could not send the code. Try again in a moment.");
  }
}

export interface RequestOtpResult {
  ok: boolean;
  devCode?: string;
  error?: string;
  retryAfterSeconds?: number;
}

export async function requestOtp(phoneRaw: string): Promise<RequestOtpResult> {
  const phone = normalisePhone(phoneRaw);
  if (!phone) {
    return {
      ok: false,
      error: "Enter a valid Nigerian mobile number (070, 080, 081, 090 or 091).",
    };
  }

  // Keep the table small without needing a scheduled job.
  await q(`delete from otp_codes where created_at < now() - interval '1 day'`);

  const latest = await one<{ seconds: string }>(
    `select extract(epoch from (now() - max(created_at)))::text as seconds
     from otp_codes where phone = $1`,
    [phone],
  );
  const sinceSeconds = Number(latest?.seconds ?? Number.POSITIVE_INFINITY);
  if (Number.isFinite(sinceSeconds) && sinceSeconds < RESEND_COOLDOWN_SECONDS) {
    const retryAfterSeconds = Math.ceil(RESEND_COOLDOWN_SECONDS - sinceSeconds);
    return {
      ok: false,
      error: `Wait ${retryAfterSeconds}s before requesting another code.`,
      retryAfterSeconds,
    };
  }

  const recent = await one<{ count: string }>(
    `select count(*)::text as count from otp_codes
     where phone = $1 and created_at > now() - interval '15 minutes'`,
    [phone],
  );
  if (Number(recent?.count ?? 0) >= MAX_CODES_PER_WINDOW) {
    return { ok: false, error: "Too many codes requested. Wait 15 minutes and try again." };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  await q(
    `insert into otp_codes (phone, code_hash, expires_at)
     values ($1, $2, now() + ($3::text || ' minutes')::interval)`,
    [phone, hashCode(phone, code), String(CODE_TTL_MINUTES)],
  );

  const { apiKey } = termiiConfig();
  if (apiKey) {
    try {
      await sendSms(phone, code);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Could not send the code.",
      };
    }
    return { ok: true };
  }

  if (otpPreviewEnabled()) {
    return { ok: true, devCode: code };
  }

  return {
    ok: false,
    error:
      "SMS delivery is not configured on this server. Ask the organiser to contact support.",
  };
}

export interface VerifyOtpResult {
  ok: boolean;
  error?: string;
}

export async function verifyOtp(phoneRaw: string, codeRaw: string): Promise<VerifyOtpResult> {
  const phone = normalisePhone(phoneRaw);
  const code = String(codeRaw ?? "").replace(/\D/g, "").slice(0, 6);

  if (!phone) return { ok: false, error: "Invalid phone number." };
  if (code.length !== 6) return { ok: false, error: "Enter the 6-digit code." };

  const record = await one<{
    id: string;
    code_hash: string;
    attempts: number;
    expires_at: string;
  }>(
    `select id, code_hash, attempts, expires_at::text
     from otp_codes
     where phone = $1 and consumed_at is null
     order by created_at desc limit 1`,
    [phone],
  );

  if (!record) return { ok: false, error: "Request a new code." };
  if (record.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many attempts. Request a new code." };
  }
  if (new Date(record.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "That code has expired. Request a new one." };
  }

  const expected = Buffer.from(record.code_hash);
  const actual = Buffer.from(hashCode(phone, code));
  const matches =
    expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!matches) {
    await q(`update otp_codes set attempts = attempts + 1 where id = $1`, [record.id]);
    return { ok: false, error: "That code is not correct." };
  }

  await q(`update otp_codes set consumed_at = now() where id = $1`, [record.id]);
  return { ok: true };
}
