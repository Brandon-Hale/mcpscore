import type { Rule } from "../types.js";
import { finding, schemaProperties } from "./helpers.js";

const MIN_DESCRIPTION_LENGTH = 20;

export const missingDescription: Rule = {
  id: "quality/tool-missing-description",
  category: "quality",
  severity: "error",
  kind: "static",
  description: "Every tool needs a description so models know when to use it.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => !tool.description?.trim())
      .map((tool) => finding(this, `Tool "${tool.name}" has no description.`, { target: tool.name }));
  },
};

export const shortDescription: Rule = {
  id: "quality/tool-short-description",
  category: "quality",
  severity: "warn",
  kind: "static",
  description: `Tool descriptions under ${MIN_DESCRIPTION_LENGTH} characters rarely explain when and how to use the tool.`,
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
  category: "quality",
  severity: "warn",
  kind: "static",
  description: "Input parameters need descriptions so models can fill them in correctly.",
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
  category: "quality",
  severity: "info",
  kind: "static",
  description: "Tool annotations (readOnlyHint, destructiveHint) help clients decide when to ask the user for confirmation.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => tool.annotations?.readOnlyHint === undefined && tool.annotations?.destructiveHint === undefined)
      .map((tool) => finding(this, `Tool "${tool.name}" declares neither readOnlyHint nor destructiveHint.`, { target: tool.name }));
  },
};

export const qualityRules: Rule[] = [missingDescription, shortDescription, paramMissingDescription, missingAnnotations];
