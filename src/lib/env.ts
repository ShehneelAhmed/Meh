
import fs from "node:fs";
import path from "node:path";

let envLoaded = false;

export function loadLocalEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const cwd = process.cwd();

  for (const file of [".env.local", ".env"]) {
    const filePath = path.join(cwd, file);

    if (!fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, "utf8");

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("#")) continue;

      const eqIdx = trimmed.indexOf("=");

      if (eqIdx === -1) continue;

      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();

      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }

      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

loadLocalEnv();

function readNumberEnv(key: string, fallback: number): number {
  const raw = process.env[key];

  if (!raw) return fallback;

  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",

  appUrl:
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",

  db: {
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: readNumberEnv("DB_PORT", 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME ?? "meh_ecommerce",
    connectionLimit: readNumberEnv("DB_CONNECTION_LIMIT", 15),
  },

  authSecret:
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "dev-only-meh-ecommerce-secret-change-in-production-2026"),

  sessionTtlHours: readNumberEnv("SESSION_TTL_HOURS", 168),
  adminSessionTtlHours: readNumberEnv("ADMIN_SESSION_TTL_HOURS", 24),

  seedAdmin: {
    email: process.env.SEED_ADMIN_EMAIL ?? "admin@meh.pk",
    password: process.env.SEED_ADMIN_PASSWORD ?? "",
  },

  // Direct Gemini API (retained for other existing modules)
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel:
    process.env.GEMINI_MODEL ?? "gemini-2.5-flash",

  // OpenRouter API
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
  openRouterModel:
    process.env.OPENROUTER_MODEL ??
    "google/gemini-2.5-flash-lite",

  safepay: {
    env: (
      process.env.SAFEPAY_ENV === "production"
        ? "production"
        : "sandbox"
    ) as "sandbox" | "production",

    apiKey: process.env.SAFEPAY_API_KEY ?? "",
    secretKey: process.env.SAFEPAY_SECRET_KEY ?? "",
    webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET ?? "",
  },

  storage: {
    provider: (
      process.env.STORAGE_PROVIDER === "cloudinary"
        ? "cloudinary"
        : "local"
    ) as "local" | "cloudinary",

    cloudinaryCloudName:
      process.env.CLOUDINARY_CLOUD_NAME ?? "",

    cloudinaryApiKey:
      process.env.CLOUDINARY_API_KEY ?? "",

    cloudinaryApiSecret:
      process.env.CLOUDINARY_API_SECRET ?? "",
  },

  email: {
    provider: (
      process.env.EMAIL_PROVIDER ?? "log"
    ) as "log" | "resend" | "smtp",

    from: process.env.EMAIL_FROM ?? "meh. <orders@meh.pk>",

    resendApiKey: process.env.RESEND_API_KEY ?? "",

    smtpHost: process.env.SMTP_HOST ?? "",
    smtpPort: readNumberEnv("SMTP_PORT", 587),
    smtpUser: process.env.SMTP_USER ?? "",
    smtpPass: process.env.SMTP_PASS ?? "",
  },

  courier: {
    provider: (
      process.env.COURIER_PROVIDER ?? "manual"
    ) as "manual" | "tcs",

    tcsApiKey: process.env.TCS_API_KEY ?? "",
  },
};

export function assertDatabaseEnv(): {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
} {
  loadLocalEnv();

  const host = process.env.DB_HOST?.trim() || env.db.host;
  const user = process.env.DB_USER?.trim() || env.db.user;
  const database =
    process.env.DB_NAME?.trim() || env.db.database;

  const password = process.env.DB_PASSWORD;

  if (!host || !user || !database) {
    throw new Error(
      "Missing required MySQL environment configuration (DB_HOST, DB_USER, DB_NAME)."
    );
  }

  if (password === undefined) {
    throw new Error(
      "DB_PASSWORD is missing. Configure DB_PASSWORD in your project root .env file before connecting to MySQL."
    );
  }

  if (
    env.nodeEnv === "production" &&
    (!env.authSecret || env.authSecret.length < 32)
  ) {
    throw new Error(
      "AUTH_SECRET must be at least 32 characters in production."
    );
  }

  return {
    host,
    port: readNumberEnv("DB_PORT", env.db.port),
    user,
    password,
    database,
    connectionLimit: readNumberEnv(
      "DB_CONNECTION_LIMIT",
      env.db.connectionLimit
    ),
  };
}
