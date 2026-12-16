import type { AiEffort } from "./ai-review.js";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

/** Read lazily so each handler only requires the variables it uses. */
export const config = {
  get tableName() { return required("TABLE_NAME"); },
  get bucketName() { return required("BUCKET_NAME"); },
  get queueUrl() { return required("QUEUE_URL"); },
  get rateLimitPerHour() { return positiveInt("RATE_LIMIT_PER_HOUR", 20); },
  get dedupeWindowSeconds() { return positiveInt("DEDUPE_WINDOW_SECONDS", 600); },
  get scanTimeoutMs() { return positiveInt("SCAN_TIMEOUT_MS", 15_000); },
  /** Whole-scan limit; must stay below the worker Lambda's timeout. */
  get scanDeadlineMs() { return positiveInt("SCAN_DEADLINE_MS", 60_000); },
  /** A queued or running scan older than this is treated as abandoned. */
  get staleScanSeconds() { return positiveInt("STALE_SCAN_SECONDS", 300); },
  /** SSM SecureString parameter holding the Anthropic API key. Unset disables AI review. */
  get anthropicKeyParameter() { return process.env.ANTHROPIC_API_KEY_PARAMETER || undefined; },
  /** New AI reviews per UTC day; cached reviews do not count. Caps Claude API spend. */
  get aiDailyLimit() { return positiveInt("AI_DAILY_LIMIT", 100); },
  get aiTimeoutMs() { return positiveInt("AI_TIMEOUT_MS", 90_000); },
  get aiEffort(): AiEffort {
    const value = process.env.AI_EFFORT ?? "medium";
    if (value !== "low" && value !== "medium" && value !== "high") throw new Error("AI_EFFORT must be low, medium or high");
    return value;
  },
};
