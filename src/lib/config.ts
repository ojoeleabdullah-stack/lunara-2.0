/**
 * Environment configuration for the real backend.
 *
 * Local development can run on the embedded Postgres (PGlite). A deployment
 * sets DATABASE_URL and the same SQL runs on a managed Postgres instance.
 */

export const isProduction = process.env.NODE_ENV === "production";

const DEV_SESSION_SECRET = "lunara-local-development-only-secret";

export interface ConfigIssue {
  key: string;
  message: string;
  severity: "error" | "warning";
}

export function sessionSecret(): string {
  const value = process.env.SESSION_SECRET?.trim();
  if (value && value.length >= 32) return value;
  if (value && !isProduction) return value;
  if (isProduction) {
    throw new Error(
      "SESSION_SECRET must be set to at least 32 characters in production.",
    );
  }
  return DEV_SESSION_SECRET;
}

export function appUrl(): string {
  const configured =
    process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");

  // Vercel injects these at runtime; use them so share links are correct even
  // before APP_URL is configured.
  const vercel =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercel) {
    return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }

  return isProduction ? "https://lunara.ng" : "http://localhost:3000";
}

export function databaseUrl(): string | null {
  const value = process.env.DATABASE_URL?.trim();
  return value || null;
}

export function databaseSsl(): boolean {
  return process.env.DATABASE_SSL === "true";
}

export function termiiConfig(): { apiKey: string | null; sender: string } {
  return {
    apiKey: process.env.TERMII_API_KEY?.trim() || null,
    sender: process.env.TERMII_SENDER_ID?.trim() || "LUNARA",
  };
}

/** On-screen OTP is an explicit local-development tool, never automatic. */
export function otpPreviewEnabled(): boolean {
  return !isProduction && process.env.DEV_SHOW_OTP === "1";
}

/**
 * Temporary authentication switch. OTP is the default and the only mode that
 * proves the person controls the phone number. `AUTH_MODE=phone` deliberately
 * skips verification and must only be used for a short pilot.
 */
export type AuthMode = "otp" | "phone";

export function authMode(): AuthMode {
  return process.env.AUTH_MODE?.trim().toLowerCase() === "phone" ? "phone" : "otp";
}

export function phoneOnlyAuth(): boolean {
  return authMode() === "phone";
}

export function paystackSecret(): string | null {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || null;
}

export function paystackFallbackEmail(): string {
  return process.env.PAYSTACK_FALLBACK_EMAIL?.trim() || "payments@lunara.ng";
}

export function bankDetails(): {
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
} {
  return {
    bankName: process.env.LUNARA_BANK_NAME?.trim() || null,
    accountName: process.env.LUNARA_ACCOUNT_NAME?.trim() || null,
    accountNumber: process.env.LUNARA_ACCOUNT_NUMBER?.trim() || null,
  };
}

export function configIssues(): ConfigIssue[] {
  const issues: ConfigIssue[] = [];

  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    issues.push({
      key: "SESSION_SECRET",
      message: "Not set. Sessions are signed with a development key.",
      severity: isProduction ? "error" : "warning",
    });
  } else if (secret.length < 32) {
    issues.push({
      key: "SESSION_SECRET",
      message: "Shorter than 32 characters.",
      severity: isProduction ? "error" : "warning",
    });
  }

  if (!databaseUrl()) {
    issues.push({
      key: "DATABASE_URL",
      message: "Not set. Using the embedded PGlite database.",
      severity: isProduction ? "error" : "warning",
    });
  }

  if (phoneOnlyAuth()) {
    issues.push({
      key: "AUTH_MODE",
      message:
        "Phone-only sign-in is active. No OTP is required; switch AUTH_MODE to otp to restore verification.",
      severity: "warning",
    });
  } else if (!termiiConfig().apiKey) {
    issues.push({
      key: "TERMII_API_KEY",
      message: "Not set. Sign-in codes cannot be sent unless DEV_SHOW_OTP=1 locally.",
      severity: isProduction ? "error" : "warning",
    });
  }

  if (isProduction && !paystackSecret()) {
    issues.push({
      key: "PAYSTACK_SECRET_KEY",
      message: "Not set. Card payments are disabled; other methods still work.",
      severity: "warning",
    });
  }

  return issues;
}
