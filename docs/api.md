# API contract

The website and the backend communicate only through this HTTP API. Neither imports the other's code.

- **Production:** API Gateway URL (CDK output `ApiUrl`)
- **Local:** `pnpm --filter @mcpscore/api dev` serves the same contract at `http://localhost:4000`

All responses are JSON. Errors have the shape `{ "error": string }`.

## POST /scans

Starts a scan, or returns a recent one for the same server.

Request: `{ "url": "https://example.com/mcp" }`. `url` may also be a bare domain (`mcp.example.com`), which is treated as https. When no path is given, the scanner tries `/mcp`, `/` and then `/sse` (legacy transport). https only in production; query strings are rejected because reports are public.

| Status | Body |
|---|---|
| 202 | `{ scanId, serverId, status: "queued", reused: false }` |
| 200 | `{ scanId, serverId, status, reused: true }` (scan in progress or under 10 minutes old) |
| 400 | invalid URL |
| 429 | rate limited |

## GET /scans/{scanId}

| Field | Type | Notes |
|---|---|---|
| `scanId`, `serverId`, `url` | string | |
| `status` | `queued` \| `running` \| `done` \| `failed` | |
| `createdAt`, `updatedAt` | ISO date-time | |
| `score`, `grade` | number, `A`-`F` | when `done` |
| `report` | Report | when `done`; see below |
| `errorCode` | `auth_required` \| `blocked_address` \| `unreachable` \| `timeout` \| `not_mcp` \| `unknown` | when `failed` |
| `error` | string | human-readable message, when `failed` |

Finished scans never change and may be cached.

### Report

```jsonc
{
  "schemaVersion": "1",
  "scoringVersion": "1",
  "target": "https://example.com/mcp",   // the endpoint actually scanned
  "transport": "streamable-http",       // or "sse" (legacy) or "stdio" (CLI only)
  "scannedAt": "2026-12-16T04:00:00.000Z",
  "durationMs": 512,
  "server": { "name": "weather", "version": "1.0.0", "protocolVersion": "2025-11-25", "toolCount": 2, "resourceCount": 0, "promptCount": 0 },
  "definitionsHash": "…",
  "score": { "overall": 87, "grade": "B", "categories": { "quality": 75, "security": 100, "performance": 100, "compliance": 95 } },
  "tools": [{ "name": "search", "title": null, "description": "…", "parameterCount": 2, "readOnly": true, "destructive": null }],
  "findings": [{ "ruleId": "quality/param-missing-description", "category": "quality", "severity": "warn", "message": "…", "target": "search" }],
  "rulesRun": ["quality/tool-missing-description", "…"],
  "aiReview": {                         // optional; absent when no reviewer ran (e.g. the CLI)
    "status": "completed",              // or "skipped" / "unavailable", with `reason` saying why
    "model": "claude-opus-5-5",         // nullable; may name a fallback model
    "summary": "…",                     // nullable
    "reason": null,                     // nullable
    "findings": [{ "ruleId": "ai/unclear-description", "category": "quality", "severity": "info", "message": "…", "target": "search" }]
  }
}
```

`aiReview.findings` are advisory: they are listed separately and never change `score`.

## GET /search?q={query}

Searches the official MCP Registry for remote servers (2 to 100 characters). Results are cached for 5 minutes.

```jsonc
{
  "query": "weather",
  "results": [{
    "name": "ai.example/weather",
    "title": "Example Weather",          // nullable
    "description": "…",                  // nullable
    "version": "1.0.0",                  // nullable
    "websiteUrl": "https://…",           // nullable, https only
    "iconUrl": "https://…",              // nullable, https only
    "remotes": [{ "type": "streamable-http", "url": "https://…/mcp", "requiresAuth": false, "scannable": true }]
  }]
}
```

Only active, latest-version servers with at least one remote endpoint are returned. `scannable` is false for unsupported transports or URLs with placeholders. Returns 502 if the registry is unreachable.

## GET /servers/{serverId}

Latest result for a server; used for badges.

`{ serverId, url, name, latestScanId, latestScore, latestGrade, toolCount?, updatedAt }`

`toolCount` is missing for servers last scanned before it was recorded.

## GET /leaderboard?limit={1-100}&cursor={cursor}

Servers that have completed at least one scan on this site, highest latest score first. Failed scans never add a server. Cached for 60 seconds.

```jsonc
{
  "servers": [{ "rank": 1, "serverId": "…", "url": "…", "name": "weather", "latestScanId": "…", "latestScore": 100, "latestGrade": "A", "toolCount": 2, "updatedAt": "…" }],
  "nextCursor": "…"   // pass as `cursor` for the next page; null on the last page
}
```

`limit` defaults to 50. Cursors are opaque; a cursor this API did not issue returns 400.

## GET /rules

`{ scoringVersion, rules: [{ id, title, category, severity, kind, description, rationale, remediation }] }`

Includes the AI review's checks (`kind: "ai"`, ids starting `ai/`).
