import { describe, expect, it } from "vitest";
import { classifyInput } from "../src/lib/input";

describe("classifyInput", () => {
  it.each([
    ["https://example.com/mcp", "address"],
    ["http://localhost:4100/good/mcp", "address"],
    ["mcp.example.com", "address"],
    ["example.com/v1/mcp", "address"],
    ["localhost:4100/good/mcp", "address"],
    ["weather", "search"],
    ["github issues", "search"],
    ["v1.2 weather", "search"],
    ["   ", "empty"],
  ])("%j is %s", (input, expected) => {
    expect(classifyInput(input)).toBe(expected);
  });
});
