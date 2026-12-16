import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, type LeaderboardCursor } from "../src/lib/db.js";

const cursor: LeaderboardCursor = {
  key: { PK: "SERVER#abcdefghijklmnopqrstuv", SK: "META", GSI2PK: "LEADERBOARD", GSI2SK: "087#abcdefghijklmnopqrstuv" },
  rank: 51,
};

describe("leaderboard cursor", () => {
  it("round-trips", () => {
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it("rejects anything this API did not issue", () => {
    const forged = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    expect(decodeCursor("not-base64-json")).toBeNull();
    expect(decodeCursor(forged({ ...cursor, key: { ...cursor.key, PK: "SCAN#x" } }))).toBeNull();
    expect(decodeCursor(forged({ ...cursor, key: { ...cursor.key, GSI2PK: "OTHER" } }))).toBeNull();
    expect(decodeCursor(forged({ ...cursor, rank: 0 }))).toBeNull();
    expect(decodeCursor("a".repeat(600))).toBeNull();
  });
});
