import type { Rule } from "../types.js";
import { finding, schemaProperties } from "./helpers.js";

const MIN_DESCRIPTION_LENGTH = 20;

export const missingDescription: Rule = {
  id: "quality/tool-missing-description",
  title: "Tool has a description",
  category: "quality",
  severity: "error",
  kind: "static",
  description: "Every tool needs a description so models know when to use it.",
  rationale: "Models choose tools by reading their descriptions. A tool without one is either ignored or used at the wrong time.",
  remediation: "Add a description that says what the tool does, when to use it and what it returns.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => !tool.description?.trim())
      .map((tool) => finding(this, `Tool "${tool.name}" has no description.`, { target: tool.name }));
  },
};

export const shortDescription: Rule = {
  id: "quality/tool-short-description",
  title: "Tool description is detailed enough",
  category: "quality",
  severity: "warn",
  kind: "static",
  description: `Tool descriptions under ${MIN_DESCRIPTION_LENGTH} characters rarely explain when and how to use the tool.`,
  rationale: "Very short descriptions rarely explain when a tool should be used, so models guess.",
  remediation: "Expand the description to cover purpose, when to use it, and notable limits or side effects.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => {
        const length = tool.description?.trim().length ?? 0;
        return length > 0 && length < MIN_DESCRIPTION_LENGTH;
      })
      .map((tool) =>
        finding(this, `Tool "${tool.name}" has a very short description (${tool.description?.trim().length} characters).`, {
          target: tool.name,
        }),
      );
  },
};

export const paramMissingDescription: Rule = {
  id: "quality/param-missing-description",
  title: "Parameters are documented",
  category: "quality",
  severity: "warn",
  kind: "static",
  description: "Input parameters need descriptions so models can fill them in correctly.",
  rationale: "Without parameter descriptions, models guess formats and meanings, which causes failed or wrong calls.",
  remediation: "Add a \"description\" to each property in the tool's inputSchema, including format and examples where useful.",
  run({ snapshot }) {
    return snapshot.tools.flatMap((tool) => {
      const undocumented = Object.entries(schemaProperties(tool.inputSchema))
        .filter(([, schema]) => {
          const description = (schema as { description?: unknown } | null)?.description;
          return typeof description !== "string" || description.trim() === "";
        })
        .map(([name]) => name);
      return undocumented.length === 0
        ? []
        : [finding(this, `Tool "${tool.name}" has undocumented parameters: ${undocumented.join(", ")}.`, { target: tool.name })];
    });
  },
};

export const missingAnnotations: Rule = {
  id: "quality/tool-missing-annotations",
  title: "Tool declares safety annotations",
  category: "quality",
  severity: "info",
  kind: "static",
  description: "Tool annotations (readOnlyHint, destructiveHint) help clients decide when to ask the user for confirmation.",
  rationale: "Without annotations, clients must assume a tool may be destructive, so users get asked to approve even harmless reads and learn to click through.",
  remediation: "Set annotations.readOnlyHint to true for tools that only read data, or destructiveHint for tools that change or delete it.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => tool.annotations?.readOnlyHint === undefined && tool.annotations?.destructiveHint === undefined)
      .map((tool) => finding(this, `Tool "${tool.name}" declares neither readOnlyHint nor destructiveHint.`, { target: tool.name }));
  },
};

export const qualityRules: Rule[] = [missingDescription, shortDescription, paramMissingDescription, missingAnnotations];
