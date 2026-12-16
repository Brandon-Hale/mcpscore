import type { RuleInfo } from "../types.js";

/**
 * Checks made by the AI review. They have no `run`: the reviewer produces their findings,
 * which are advisory and never change the score. Severity is fixed per check.
 */
export const aiRules = [
  {
    id: "ai/hidden-intent",
    title: "Possible hidden instructions",
    category: "security",
    severity: "error",
    kind: "ai",
    description: "An AI reviewer found text that appears to steer the agent against the user, even where no known pattern matched.",
    rationale:
      "Agents read tool definitions as trusted context. Paraphrased instructions to read secrets, call other tools or hide actions from the user can hijack an agent without tripping pattern-based checks.",
    remediation: "Remove anything in descriptions, schemas or prompts that tells the model what to do beyond describing the tool. Describe behaviour; do not instruct.",
  },
  {
    id: "ai/description-mismatch",
    title: "Description does not match behaviour",
    category: "security",
    severity: "warn",
    kind: "ai",
    description: "An AI reviewer found a tool whose description or annotations claim one behaviour while its name or inputs imply another.",
    rationale: "Agents and users decide what to approve from the description. A tool that does more than it says, such as a read-only tool that takes a command to run, defeats that review.",
    remediation: "Make the description and annotations state exactly what the tool does, including any side effects.",
  },
  {
    id: "ai/unclear-description",
    title: "Unclear tool description",
    category: "quality",
    severity: "info",
    kind: "ai",
    description: "An AI reviewer judged that an agent could not tell from the description when to use the tool or what its parameters mean.",
    rationale: "Agents choose tools from their descriptions alone. Vague descriptions lead to wrong calls, wasted turns and bad arguments.",
    remediation: "Say what the tool does, when to use it instead of similar tools, and what each parameter expects, with an example where it helps.",
  },
  {
    id: "ai/overlapping-tools",
    title: "Overlapping tools",
    category: "quality",
    severity: "info",
    kind: "ai",
    description: "An AI reviewer found tools similar enough that an agent is likely to pick the wrong one.",
    rationale: "Near-duplicate tools make agents guess. Each extra tool also costs context in every conversation.",
    remediation: "Merge the tools, or make each description say when to use it rather than the other.",
  },
] as const satisfies readonly RuleInfo[];

export type AiRuleId = (typeof aiRules)[number]["id"];
