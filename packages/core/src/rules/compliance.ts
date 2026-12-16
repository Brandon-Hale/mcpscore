import { Ajv } from "ajv";
import { Ajv2020 } from "ajv/dist/2020.js";
import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/sdk/types.js";
import type { Rule } from "../types.js";
import { finding } from "./helpers.js";

/** Tool name format recommended by the MCP specification (2025-11-25). */
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;

export const invalidInputSchema: Rule = {
  id: "compliance/invalid-input-schema",
  title: "Input schema is valid",
  category: "compliance",
  severity: "error",
  kind: "static",
  description: "A tool's inputSchema must be a valid JSON Schema of type object.",
  rationale: "An invalid inputSchema can make clients reject the tool or send arguments the server cannot handle.",
  remediation: "Make inputSchema a valid JSON Schema object with \"type\": \"object\" and a \"properties\" map.",
  run({ snapshot }) {
    // Validate schemas against the JSON Schema meta-schema only. Compiling untrusted schemas
    // would generate code from them, which is unnecessary risk for a structural check.
    const draft2020 = new Ajv2020({ strict: false, logger: false });
    const draft07 = new Ajv({ strict: false, logger: false });
    return snapshot.tools.flatMap((tool) => {
      if (tool.inputSchema?.type !== "object") {
        return [finding(this, `Tool "${tool.name}" inputSchema must have type "object".`, { target: tool.name })];
      }
      // MCP defaults to JSON Schema 2020-12 unless the schema says otherwise.
      const declared = typeof tool.inputSchema.$schema === "string" ? tool.inputSchema.$schema : "";
      const ajv = declared.includes("draft-07") ? draft07 : draft2020;
      try {
        if (ajv.validateSchema(tool.inputSchema)) return [];
        const reason = ajv.errorsText(ajv.errors, { dataVar: "inputSchema" });
        return [finding(this, `Tool "${tool.name}" inputSchema is not valid JSON Schema: ${reason}`, { target: tool.name })];
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return [finding(this, `Tool "${tool.name}" inputSchema could not be checked: ${reason}`, { target: tool.name, severity: "warn" })];
      }
    });
  },
};

export const toolNameFormat: Rule = {
  id: "compliance/tool-name-format",
  title: "Tool name follows the spec",
  category: "compliance",
  severity: "warn",
  kind: "static",
  description: "Tool names should be 1-128 characters using only letters, digits, underscore, hyphen and dot.",
  rationale: "Names outside the recommended format may be rejected or mangled by some clients.",
  remediation: "Use 1 to 128 characters from A-Z, a-z, 0-9, underscore, hyphen and dot.",
  run({ snapshot }) {
    return snapshot.tools
      .filter((tool) => !TOOL_NAME_PATTERN.test(tool.name))
      .map((tool) => finding(this, `Tool name "${tool.name}" does not follow the recommended format.`, { target: tool.name }));
  },
};

export const duplicateToolNames: Rule = {
  id: "compliance/duplicate-tool-names",
  title: "Tool names are unique",
  category: "compliance",
  severity: "error",
  kind: "static",
  description: "Tool names must be unique within a server.",
  rationale: "Clients identify tools by name, so duplicates mean one tool hides another.",
  remediation: "Give every tool a distinct name.",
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
  title: "Uses the latest protocol version",
  category: "compliance",
  severity: "info",
  kind: "dynamic",
  description: `Servers should support the latest MCP protocol version (${LATEST_PROTOCOL_VERSION}).`,
  rationale: "Older protocol versions miss newer features and safety improvements.",
  remediation: "Upgrade to a current MCP SDK release, which negotiates the latest protocol version.",
  run({ snapshot }) {
    const version = snapshot.protocolVersion;
    if (version === null || version === LATEST_PROTOCOL_VERSION) return [];
    return [finding(this, `Server negotiated protocol version ${version}; the latest is ${LATEST_PROTOCOL_VERSION}.`)];
  },
};

export const listFailed: Rule = {
  id: "compliance/list-failed",
  title: "Declared capabilities work",
  category: "compliance",
  severity: "warn",
  kind: "dynamic",
  description: "If a server declares resources or prompts, listing them must succeed.",
  rationale: "Clients call these lists when they see the capability. Errors there break or slow down client start-up.",
  remediation: "Implement resources/list and prompts/list, or stop declaring capabilities the server does not support.",
  run({ snapshot }) {
    return Object.entries(snapshot.listErrors).map(([kind, error]) =>
      finding(this, `Server declares ${kind} but listing them failed: ${error}`),
    );
  },
};

export const complianceRules: Rule[] = [invalidInputSchema, toolNameFormat, duplicateToolNames, outdatedProtocolVersion, listFailed];
