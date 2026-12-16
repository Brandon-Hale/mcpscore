import type { Rule } from "../types.js";
import { finding } from "./helpers.js";

/** Rough token estimate; good enough for thresholds, not for billing. */
const CHARS_PER_TOKEN = 4;
const TOOL_LIST_TOKENS_WARN = 5_000;
const TOOL_LIST_TOKENS_ERROR = 15_000;
const TOOL_COUNT_WARN = 40;
const CONNECT_MS_WARN = 2_000;
const CONNECT_MS_ERROR = 5_000;

export const toolListSize: Rule = {
  id: "performance/tool-list-size",
  title: "Tool list fits comfortably in context",
  category: "performance",
  severity: "warn",
  kind: "static",
  description: "Large tool lists consume the model's context window on every request.",
  rationale: "Tool definitions are sent to the model on every request. Large lists cost tokens and crowd out the conversation.",
  remediation: "Shorten verbose descriptions, remove rarely used tools, or split the server by purpose.",
  run({ snapshot }) {
    const estimatedTokens = Math.round(JSON.stringify(snapshot.tools).length / CHARS_PER_TOKEN);
    if (estimatedTokens >= TOOL_LIST_TOKENS_ERROR) {
      return [finding(this, `Tool definitions use about ${estimatedTokens} tokens of context.`, { severity: "error" })];
    }
    if (estimatedTokens >= TOOL_LIST_TOKENS_WARN) {
      return [finding(this, `Tool definitions use about ${estimatedTokens} tokens of context.`)];
    }
    return [];
  },
};

export const toolCount: Rule = {
  id: "performance/tool-count",
  title: "Reasonable number of tools",
  category: "performance",
  severity: "warn",
  kind: "static",
  description: `More than ${TOOL_COUNT_WARN} tools makes it harder for models to pick the right one.`,
  rationale: "With many tools, models are more likely to pick the wrong one.",
  remediation: "Merge overlapping tools or split the server into focused servers.",
  run({ snapshot }) {
    const count = snapshot.tools.length;
    return count > TOOL_COUNT_WARN ? [finding(this, `Server exposes ${count} tools.`)] : [];
  },
};

export const slowHandshake: Rule = {
  id: "performance/slow-handshake",
  title: "Fast connection handshake",
  category: "performance",
  severity: "warn",
  kind: "dynamic",
  description: `The initialize handshake should complete in under ${CONNECT_MS_WARN} ms.`,
  rationale: "A slow initialize delays every session that connects to the server.",
  remediation: "Defer expensive start-up work until a tool is first called, and check hosting cold starts.",
  run({ snapshot }) {
    const ms = snapshot.timings.connectMs;
    if (ms >= CONNECT_MS_ERROR) return [finding(this, `Handshake took ${ms} ms.`, { severity: "error" })];
    if (ms >= CONNECT_MS_WARN) return [finding(this, `Handshake took ${ms} ms.`)];
    return [];
  },
};

export const performanceRules: Rule[] = [toolListSize, toolCount, slowHandshake];
