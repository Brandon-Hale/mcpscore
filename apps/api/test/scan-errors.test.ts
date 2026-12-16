import { describe, expect, it } from "vitest";
import { classifyScanError } from "../src/lib/scan-errors.js";
import { BlockedAddressError } from "../src/lib/ssrf.js";

const withCode = (code: unknown, name = "Error") => Object.assign(new Error("x"), { code, name });

describe("classifyScanError", () => {
  it.each([
    [withCode(401), "auth_required"],
    [withCode(403), "auth_required"],
    [Object.assign(new Error("x"), { name: "UnauthorizedError" }), "auth_required"],
    [new TypeError("fetch failed", { cause: new BlockedAddressError("10.0.0.1") }), "blocked_address"],
    [new TypeError("fetch failed", { cause: withCode("ECONNREFUSED") }), "unreachable"],
    [new TypeError("fetch failed", { cause: withCode("ENOTFOUND") }), "unreachable"],
    [withCode(-32001), "timeout"],
    [new DOMException("The operation timed out.", "TimeoutError"), "timeout"],
    [withCode(404), "not_mcp"],
    [new Error("something odd"), "unknown"],
    ["not even an error", "unknown"],
  ])("classifies %o as %s", (error, expected) => {
    expect(classifyScanError(error).code).toBe(expected);
  });
});
