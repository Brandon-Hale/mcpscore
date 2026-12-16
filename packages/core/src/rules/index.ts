import type { Rule } from "../types.js";
import { complianceRules } from "./compliance.js";
import { performanceRules } from "./performance.js";
import { qualityRules } from "./quality.js";
import { securityRules } from "./security.js";

export const defaultRules: readonly Rule[] = [...qualityRules, ...complianceRules, ...securityRules, ...performanceRules];

export * from "./compliance.js";
export * from "./performance.js";
export * from "./quality.js";
export * from "./security.js";
