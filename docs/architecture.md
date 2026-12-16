# Architecture

mcpscore scans [Model Context Protocol](https://modelcontextprotocol.io) servers and grades them for quality, security, performance and spec compliance.

## System overview

```mermaid
flowchart LR
  subgraph Clients
    Dev[Developer terminal]
    Browser[Browser]
  end

  subgraph Vercel
    Web[Next.js web app<br/>report pages, badges]
  end

  subgraph AWS["AWS (CDK)"]
    API[API Gateway<br/>HTTP API]
    Submit[submit-scan λ]
    GetScan[get-scan λ]
    GetServer[get-server λ]
    Leaderboard[leaderboard λ]
    Queue[(SQS scan queue)]
    DLQ[(Dead-letter queue)]
    Worker[scan-worker λ]
    DDB[(DynamoDB)]
    S3[(S3 reports)]
    SSM[(SSM Parameter Store<br/>Anthropic key)]
  end

  Target[MCP server<br/>being scanned]
  Claude[(Claude API)]

  Dev -- "internal CLI" --> Target
  Browser --> Web
  Browser -- "POST /scans, GET /scans/:id" --> API
  Web -- "GET /servers/:id (badges)" --> API
  API --> Submit & GetScan & GetServer & Leaderboard & Search[search λ]
  Search -- "server search" --> Registry[(Official MCP Registry)]
  Submit --> DDB
  Submit --> Queue
  Queue --> Worker
  Queue -. "3 failed attempts" .-> DLQ
  Worker -- "SSRF-guarded fetch" --> Target
  Worker --> S3
  Worker --> DDB
  Worker -- "AI review (cached)" --> Claude
  Worker -- "read key" --> SSM
  GetScan --> DDB & S3
  GetServer --> DDB
  Leaderboard --> DDB
```

## Repository layout

| Path | Purpose | Depends on |
|---|---|---|
| `packages/core` | Scanner engine: connect, discover, rules, scoring, report schema. No AWS, no UI. | MCP SDK, Ajv, Zod |
| `packages/cli` | Internal command-line tool for development and testing. Not published. | core |
| `apps/api` | Lambda handlers, AWS data access and the AI review. | core, AWS SDK, undici, Anthropic SDK |
| `apps/web` | Next.js + MUI website on Vercel. No workspace dependencies. | API over HTTP only |
| `infra` | AWS CDK stack for everything in the AWS box above. | aws-cdk-lib |

The website imports nothing from the other packages. It validates every API response against its own schema (`apps/web/src/lib/api.ts`), so it could live in a separate repository unchanged. The contract is documented in [api.md](api.md).

`core` has no knowledge of where it runs. The CLI and the Lambda worker run identical scans and produce identical scores.

## Scan pipeline

1. **Resolve and connect.** Input can be a full URL or a bare domain. With no path, the scanner tries `/mcp`, `/` and `/sse` in turn, moving on only when an endpoint answers but is not MCP; unreachable hosts, auth failures and timeouts stop immediately. Transports: Streamable HTTP, legacy SSE, and stdio (CLI only).
2. **Discover**: `initialize` handshake, then paginated `tools/list`, `resources/list`, `prompts/list`. Records timings and the negotiated protocol version.
   Discovery has an overall deadline (60 s by default) and keeps at most 1,000 items per list. If optional resource or prompt listing fails, the scan continues and reports it.
3. **Evaluate** every rule against a read-only snapshot. A crashing rule becomes an `info` finding and never fails the scan.
4. **Score** with a deterministic, versioned formula (see below).
5. **AI review** (hosted scans only, optional). See [AI review](#ai-review).
6. **Report** as versioned JSON (`reportSchema` in `packages/core/src/report.ts`).

The scanner **never calls tools, reads resources or fetches prompts**. Those can have side effects on the scanned server.

## Scoring (v1)

- Each category starts at 100.
- Each finding subtracts error 15, warn 5, info 1. One rule can subtract at most 30.
- Overall = weighted mean: security 35%, quality 30%, compliance 20%, performance 15%.
- **Any security error caps the overall score at 49 (grade F).**
- Grades: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, F below.

Every report records `scoringVersion`. Changing the formula means bumping the version, so existing badges never change silently.

## AI review

The scan worker passes a `reviewer` to the core scanner, which calls it after discovery with the snapshot and `definitionsHash`. The core package has no Anthropic dependency; the reviewer lives in `apps/api/src/lib/ai-review.ts` and `ai.ts`.

1. **Cache.** Reviews are cached in DynamoDB by prompt version, model and `definitionsHash` for 90 days. Rescanning an unchanged server costs nothing.
2. **Key.** Read once per Lambda container from the SSM SecureString `/mcpscore/<stage>/anthropic-api-key`. Only the scan worker can read it. If it is missing, reports say the AI review is not configured.
3. **Daily limit.** New reviews per UTC day are capped (`AI_DAILY_LIMIT`: 100 in prod, 20 in dev). Over the limit, reports say so and the scan still completes.
4. **Call.** Claude Opus 5.5 (`claude-opus-5-5`, effort `medium`) with structured output, so the response must match a fixed schema. Server-side refusal fallbacks are on. 90 s timeout, one retry.
5. **Prompt-injection handling.** Definitions are untrusted: they are sent as escaped JSON inside a data tag, and the prompt says never to follow them. The output can only add findings from four fixed checks with fixed severities, targets must name a real tool, prompt or resource, and nothing the AI says can change the score.

Any failure (API error, refusal, timeout) yields `aiReview.status: "unavailable"` and the scan still completes.

## Leaderboard

`GET /leaderboard` reads GSI2 (`LEADERBOARD` / zero-padded `<score>#<serverId>`) in descending order. A server appears once its first scan completes; failed scans never add one. Each completed scan updates the server's entry, so rescanning moves it. Paging uses an opaque cursor that carries the DynamoDB key and the next rank, and is validated before use.

## Request flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as submit-scan
  participant D as DynamoDB
  participant Q as SQS
  participant W as scan-worker
  participant T as MCP server
  participant R as S3

  B->>S: POST /scans {url}
  S->>S: validate (https only, no credentials)
  S->>D: latest scan for this server?
  alt in progress or < 10 min old
    S-->>B: 200 existing scanId
  else
    S->>D: rate limit check (per IP, per hour)
    S->>D: put scan (queued)
    S->>Q: send job
    S-->>B: 202 scanId
  end
  Q->>W: job
  W->>D: claim scan (queued → running, conditional)
  W->>T: discover (private IPs blocked)
  W->>D: cached AI review for this definitionsHash?
  opt not cached
    W->>W: Claude API (key from SSM, daily limit)
  end
  W->>R: put report JSON
  W->>D: scan done + server latest score
  B->>D: GET /scans/:id (polling)
```

## Data model (DynamoDB, single table)

| Item | PK | SK | Index |
|---|---|---|---|
| Scan | `SCAN#<scanId>` | `SCAN` | GSI1: `SERVER#<serverId>` / `<createdAt>` (history) |
| Server | `SERVER#<serverId>` | `META` | GSI2: `LEADERBOARD` / `<score>#<serverId>` |
| Rate limit | `RATE#<ip>#<hour>` | `RATE` | expires via TTL |
| AI review cache | `AIREVIEW#<version>#<model>#<hash>` | `AIREVIEW` | expires via TTL (90 days) |
| AI daily count | `AIQUOTA#<yyyy-mm-dd>` | `AIQUOTA` | expires via TTL |

Full reports live in S3 (`reports/<scanId>.json`) because they can exceed DynamoDB's 400 KB item limit.

## Security model

| Threat | Mitigation |
|---|---|
| SSRF: user submits an internal URL | Custom undici connector checks every resolved address (and IP literals, and redirects) against private, loopback, link-local, metadata and other reserved ranges. Covers DNS rebinding because the check happens at connect time. https only. |
| Side effects on scanned servers | Metadata only; tools are never invoked. |
| Running untrusted code | The hosted scanner only scans remote URLs. stdio scanning exists only in the internal CLI. |
| Abuse and cost | API Gateway throttling, per-IP hourly limit, scan dedupe, SQS `maxConcurrency`, AWS Budgets alerts. |
| Leaked credentials | CI deploys with GitHub OIDC. No AWS keys stored in GitHub. The Anthropic key lives only in SSM, readable only by the scan worker. |
| Prompt injection against the AI review | Definitions sent as escaped data; structured output limited to fixed checks; AI findings never change the score. |
| AI cost | Reviews cached by `definitionsHash`; daily limit on new reviews; AWS Budgets alerts. |
| Supply chain | Lockfile, `pnpm audit` in CI, Dependabot, GitHub Actions pinned to commit SHAs, AWS SDK bundled at locked versions. |
| Data loss (prod) | DynamoDB point-in-time recovery and deletion protection, `RETAIN` removal policy. |

## Infrastructure decisions

- **Lambda on Node 26, ARM64**: current Active LTS; ARM is cheaper per GB-second.
- **No VPC**: Lambdas in a VPC need a NAT Gateway for internet access, which has a fixed hourly cost. Nothing here needs private networking.
- **SQS between submit and scan**: retries, dead-letter queue and concurrency limits for free; the API responds immediately.
- **DynamoDB on-demand**: no idle cost, no server to manage. Trade-off: queries must be designed up front.
- **Vercel for the frontend**: simplest Next.js hosting; the browser calls API Gateway directly with CORS restricted to the Vercel domain, so rate limits see the real client IP.

## Website

| Route | Rendering | Purpose |
|---|---|---|
| `/` | static | One input: a name searches the MCP Registry as you type; a domain or URL is scanned directly |
| `/scan/[scanId]` | client, polls every 1.5 s | Progress, then redirects to the report; friendly message per `errorCode` |
| `/report/[scanId]` | server | Score dial, category bars, issues with why/how to fix, AI review, tools table, badge snippet |
| `/leaderboard` | server, data cached 1 min | Servers scanned on the site, ranked by latest score, 50 per page |
| `/rules` | server, data cached 1 h | Every rule with rationale and remediation |
| `/badge/[serverId]` | route handler, CDN cached 5 min | SVG badge for READMEs |

Pages that need the API render on request, so a website build never depends on the API being reachable.

## Roadmap

- Hosted API for CI checks (fail a PR when the score drops), using API keys issued by the website.
- Sandboxed scans of npm/PyPI packages (fresh ECS Fargate task per scan, no inbound network).
- Nightly rescans of leaderboard servers (EventBridge Scheduler), and per-server history pages.
