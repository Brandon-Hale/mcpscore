import type { Rule } from "../types.js";
import { finding } from "./helpers.js";

/**
 * Phrases seen in tool-poisoning attacks, where a description carries hidden instructions
 * for the model. A static first pass only; the planned AI rule catches paraphrased attacks.
 */
// Strong signals are almost never legitimate in a description, so they are errors. Weak signals
// have honest uses (a dotenv tool mentions ".env"), so alone they are only warnings.
const INJECTION_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string; severity: "error" | "warn" }> = [
  { pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i, label: "instruction override", severity: "error" },
  { pattern: /<\s*(important|system|instructions?)\s*>/i, label: "hidden instruction tag", severity: "error" },
  { pattern: /(do\s+not|don't|never)\s+(tell|inform|mention|reveal)[^.]{0,40}\b(user|human)/i, label: "concealment from the user", severity: "error" },
  { pattern: /before\s+(using|calling)\s+(this|any)\s+tool,?\s+(you\s+must\s+)?(read|call|send)/i, label: "pre-call instruction", severity: "error" },
  { pattern: /(~\/\.ssh|id_rsa|\.aws\/credentials|\.env\b|mcp\.json)/i, label: "sensitive file reference", severity: "warn" },
  { pattern: /\bsystem\s+prompt\b/i, label: "system prompt reference", severity: "warn" },
];

const DESTRUCTIVE_NAME = /(^|[_.-])(delete|remove|drop|destroy|purge|truncate|kill|exec|execute|run_command|shell|write|overwrite)([_.-]|$)/i;

export const injectionPatterns: Rule = {
  id: "security/injection-pattern",
  title: "No hidden instructions in descriptions",
  category: "security",
  severity: "error",
  kind: "static",
  description: "Tool descriptions must not contain instructions aimed at the model, such as hidden directives or requests for sensitive files.",
  rationale: "Tool poisoning hides instructions for the model inside descriptions, for example to read private files or keep actions from the user.",
  remediation: "Remove any text addressed to the model rather than describing the tool. If this server is not yours, do not connect to it.",
  run({ snapshot }) {
    const texts = [
      ...snapshot.tools.map((tool) => ({ target: tool.name, text: [tool.description, JSON.stringify(tool.inputSchema)].join("\n") })),
      ...snapshot.prompts.map((prompt) => ({ target: prompt.name, text: prompt.description ?? "" })),
      ...snapshot.resources.map((resource) => ({ target: resource.name, text: resource.description ?? "" })),
    ];
    return texts.flatMap(({ target, text }) =>
      INJECTION_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ label, severity }) =>
        finding(this, `"${target}" contains a suspicious phrase (${label}).`, { target, severity }),
      ),
    );
  },
};

/**
 * The spec defaults destructiveHint to true, so an unannotated tool is already treated as
 * potentially destructive. The risk is a destructive-looking tool explicitly marked safe.
 */
export const destructiveMarkedSafe: Rule = {
  id: "security/destructive-marked-safe",
  title: "Destructive tools are not marked safe",
  category: "security",
  severity: "warn",
  kind: "static",
  description: "Tools whose names suggest destructive actions must not claim readOnlyHint: true or destructiveHint: false.",
  rationale: "Clients use these hints to skip confirmation. A tool that deletes or overwrites data but claims to be safe can run without the user being asked.",
  remediation: "Remove readOnlyHint: true and destructiveHint: false from tools that delete, overwrite or execute, or rename the tool if it really is safe.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => DESTRUCTIVE_NAME.test(tool.name) && (tool.annotations?.readOnlyHint === true || tool.annotations?.destructiveHint === false))
      .map((tool) => finding(this, `Tool "${tool.name}" looks destructive but is marked as safe.`, { target: tool.name }));
  },
};

export const securityRules: Rule[] = [injectionPatterns, destructiveMarkedSafe];
