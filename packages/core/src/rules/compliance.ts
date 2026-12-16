import { Ajv } from "ajv";
import addFormatsModule from "ajv-formats";
import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/sdk/types.js";
import type { Rule } from "../types.js";
import { finding } from "./helpers.js";

// ajv-formats ships CommonJS; under NodeNext the callable is on .default.
const addFormats = addFormatsModule as unknown as typeof addFormatsModule.default;

/** Tool name format recommended by the MCP specification (2025-11-25). */
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;

export const invalidInputSchema: Rule = {
  id: "compliance/invalid-input-schema",
  category: "compliance",
  severity: "error",
  kind: "static",
  description: "A tool's inputSchema must be a valid JSON Schema of type object.",
  run({ snapshot }) {
    const ajv = addFormats(new Ajv({ strict: false, validateSchema: true, logger: false }));
    return snapshot.tools.flatMap((tool) => {
      if (tool.inputSchema?.type !== "object") {
        return [finding(this, `Tool "${tool.name}" inputSchema must have type "object".`, { target: tool.name })];
      }
      try {
        ajv.compile(tool.inputSchema);
        return [];
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return [finding(this, `Tool "${tool.name}" inputSchema is not valid JSON Schema: ${reason}`, { target: tool.name })];
      }
    });
  },
};

export const toolNameFormat: Rule = {
  id: "compliance/tool-name-format",
  category: "compliance",
  severity: "warn",
  kind: "static",
  description: "Tool names should be 1-128 characters using only letters, digits, underscore, hyphen and dot.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => !TOOL_NAME_PATTERN.test(tool.name))
      .map((tool) => finding(this, `Tool name "${tool.name}" does not follow the recommended format.`, { target: tool.name }));
  },
};

export const duplicateToolNames: Rule = {
  id: "compliance/duplicate-tool-names",
  category: "compliance",
  severity: "error",
  kind: "static",
  description: "Tool names must be unique within a server.",
  run({ snapshot }) {
    const counts = new Map<string, number>();
    for (const tool of snapshot.tools) counts.set(tool.name, (counts.get(tool.name) ?? 0) + 1);
    return [...counts]
      .filter(([, count]) => count > 1)
      .map(([name, count]) => finding(this, `Tool name "${name}" is used by ${count} tools.`, { target: name }));
  },
};

export const outdatedProtocolVersion: Rule = {
  id: "compliance/outdated-protocol-version",
  category: "compliance",
  severity: "info",
  kind: "dynamic",
  description: `Servers should support the latest MCP protocol version (${LATEST_PROTOCOL_VERSION}).`,
  run({ snapshot }) {
    const version = snapshot.protocolVersion;
    if (version === null || version === LATEST_PROTOCOL_VERSION) return [];
    return [finding(this, `Server negotiated protocol version ${version}; the latest is ${LATEST_PROTOCOL_VERSION}.`)];
  },
};

export const complianceRules: Rule[] = [invalidInputSchema, toolNameFormat, duplicateToolNames, outdatedProtocolVersion];
