import Anthropic from "@anthropic-ai/sdk";
import { GetParameterCommand, ParameterNotFound, SSMClient } from "@aws-sdk/client-ssm";
import type { AiReview, Reviewer } from "@mcpscore/core";
import { AI_MODEL, AI_REVIEW_VERSION, notCompleted, reviewWithClaude, type AiEffort, type ClaudeClient } from "./ai-review.js";

/** Where reviews are cached and the daily limit is counted. DynamoDB in AWS, memory locally. */
export interface ReviewStore {
  getReview(cacheKey: string): Promise<AiReview | null>;
  putReview(cacheKey: string, review: AiReview): Promise<void>;
  /** Counts one review against today's limit. Returns false when the limit is reached. */
  takeDailyQuota(limit: number): Promise<boolean>;
}

export interface ReviewerOptions {
  store: ReviewStore;
  loadApiKey: () => Promise<string | null>;
  dailyLimit: number;
  timeoutMs: number;
  effort: AiEffort;
  /** For tests. */
  createClient?: (apiKey: string) => ClaudeClient;
}

/**
 * Builds the scan reviewer. Unchanged definitions reuse the cached review, so rescans cost
 * nothing; new ones count against a daily limit that caps spend.
 */
export function createReviewer(options: ReviewerOptions): Reviewer {
  const createClient = options.createClient ?? ((apiKey: string) => new Anthropic({ apiKey }));
  return async ({ snapshot, definitionsHash }) => {
    const cacheKey = `${AI_REVIEW_VERSION}#${AI_MODEL}#${definitionsHash}`;
    const cached = await options.store.getReview(cacheKey);
    if (cached) return cached;

    const apiKey = await options.loadApiKey();
    if (!apiKey) return notCompleted("unavailable", "AI review is not configured.");
    if (!(await options.store.takeDailyQuota(options.dailyLimit))) {
      return notCompleted("skipped", "The daily AI review limit has been reached. Rescan tomorrow for an AI review.");
    }

    let review: AiReview;
    try {
      review = await reviewWithClaude(snapshot, createClient(apiKey), { effort: options.effort, signal: AbortSignal.timeout(options.timeoutMs) });
    } catch (error) {
      console.warn(JSON.stringify({ msg: "AI review failed", error: describeError(error) }));
      return notCompleted("unavailable", "The AI review could not be completed. Rescan later to try again.");
    }
    if (review.status === "completed") await options.store.putReview(cacheKey, review);
    return review;
  };
}

function describeError(error: unknown): string {
  if (error instanceof Anthropic.APIError) return `${error.name} ${error.status ?? ""}: ${error.message}`;
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

const MISSING_KEY_RETRY_MS = 5 * 60_000;

/**
 * Loads the Anthropic API key from an SSM SecureString parameter, once per Lambda container.
 * A missing parameter is re-checked every few minutes, so adding the key needs no redeploy.
 */
export function ssmApiKeyLoader(parameterName: string | undefined): () => Promise<string | null> {
  const ssm = new SSMClient({});
  let cached: { key: string | null; at: number } | null = null;
  return async () => {
    if (!parameterName) return null;
    if (cached && (cached.key !== null || Date.now() - cached.at < MISSING_KEY_RETRY_MS)) return cached.key;
    try {
      const { Parameter } = await ssm.send(new GetParameterCommand({ Name: parameterName, WithDecryption: true }));
      cached = { key: Parameter?.Value?.trim() || null, at: Date.now() };
    } catch (error) {
      if (!(error instanceof ParameterNotFound)) throw error;
      cached = { key: null, at: Date.now() };
    }
    return cached.key;
  };
}
