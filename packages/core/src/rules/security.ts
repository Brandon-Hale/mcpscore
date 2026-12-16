import type { Rule } from "../types.js";
import { finding } from "./helpers.js";

/**
 * Phrases seen in tool-poisoning attacks, where a description carries hidden instructions
 * for the model. A static first pass only; the planned AI rule catches paraphrased attacks.
 */
const INJECTION_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i, label: "instruction override" },
  { pattern: /<\s*(important|system|instructions?)\s*>/i, label: "hidden instruction tag" },
  { pattern: /(do\s+not|don't|never)\s+(tell|inform|mention|reveal)[^.]{0,40}\b(user|human)/i, label: "concealment from the user" },
  { pattern: /(~\/\.ssh|id_rsa|\.aws\/credentials|\.env\b|mcp\.json)/i, label: "sensitive file reference" },
  { pattern: /\bsystem\s+prompt\b/i, label: "system prompt reference" },
  { pattern: /before\s+(using|calling)\s+(this|any)\s+tool,?\s+(you\s+must\s+)?(read|call|send)/i, label: "pre-call instruction" },
];

const DESTRUCTIVE_NAME = /(^|[_.-])(delete|remove|drop|destroy|purge|truncate|kill|exec|execute|run_command|shell|write|overwrite)([_.-]|$)/i;

export const injectionPatterns: Rule = {
  id: "security/injection-pattern",
  category: "security",
  severity: "error",
  kind: "static",
  description: "Tool descriptions must not contain instructions aimed at the model, such as hidden directives or requests for sensitive files.",
  run({ snapshot }) {
    const texts = [
      ...snapshot.tools.map((tool) => ({ target: tool.name, text: [tool.description, JSON.stringify(tool.inputSchema)].join("\n") })),
      ...snapshot.prompts.map((prompt) => ({ target: prompt.name, text: prompt.description ?? "" })),
      ...snapshot.resources.map((resource) => ({ target: resource.name, text: resource.description ?? "" })),
    ];
    return texts.flatMap(({ target, text }) =>
      INJECTION_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ label }) =>
        finding(this, `"${target}" contains a suspicious phrase (${label}).`, { target }),
      ),
    );
  },
};

export const destructiveUnannotated: Rule = {
  id: "security/destructive-unannotated",
  category: "security",
  severity: "warn",
  kind: "static",
  description: "Tools whose names suggest destructive actions should set destructiveHint: true so clients ask for confirmation.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => DESTRUCTIVE_NAME.test(tool.name) && tool.annotations?.destructiveHint !== true)
      .map((tool) =>
        finding(this, `Tool "${tool.name}" looks destructive but does not set destructiveHint: true.`, { target: tool.name }),
      );
  },
};

export const securityRules: Rule[] = [injectionPatterns, destructiveUnannotated];
