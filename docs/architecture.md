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
    Queue[(SQS scan queue)]
    DLQ[(Dead-letter queue)]
    Worker[scan-worker λ]
    DDB[(DynamoDB)]
    S3[(S3 reports)]
  end

  Target[MCP server<br/>being scanned]

  Dev -- "internal CLI" --> Target
  Browser --> Web
  Browser -- "POST /scans, GET /scans/:id" --> API
  Web -- "GET /servers/:id (badges)" --> API
  API --> Submit & GetScan & GetServer & Search[search λ]
  Search -- "server search" --> Registry[(Official MCP Registry)]
  Submit --> DDB
  Submit --> Queue
  Queue --> Worker
  Queue -. "3 failed attempts" .-> DLQ
  Worker -- "SSRF-guarded fetch" --> Target
  Worker --> S3
  Worker --> DDB
  GetScan --> DDB & S3
  GetServer --> DDB
```

## Repository layout

| Path | Purpose | Depends on |
|---|---|---|
| `packages/core` | Scanner engine: connect, discover, rules, scoring, report schema. No AWS, no UI. | MCP SDK, Ajv, Zod |
| `packages/cli` | Internal command-line tool for development and testing. Not published. | core |
| `apps/api` | Lambda handlers and AWS data access. | core, AWS SDK, undici |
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
5. **Report** as versioned JSON (`reportSchema` in `packages/core/src/report.ts`).

The scanner **never calls tools, reads resources or fetches prompts**. Those can have side effects on the scanned server.

## Scoring (v1)

- Each category starts at 100.
- Each finding subtracts error 15, warn 5, info 1. One rule can subtract at most 30.
- Overall = weighted mean: security 35%, quality 30%, compliance 20%, performance 15%.
- **Any security error caps the overall score at 49 (grade F).**
- Grades: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, F below.

Every report records `scoringVersion`. Changing the formula means bumping the version, so existing badges never change silently.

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

Full reports live in S3 (`reports/<scanId>.json`) because they can exceed DynamoDB's 400 KB item limit.

## Security model

| Threat | Mitigation |
|---|---|
| SSRF: user submits an internal URL | Custom undici connector checks every resolved address (and IP literals, and redirects) against private, loopback, link-local, metadata and other reserved ranges. Covers DNS rebinding because the check happens at connect time. https only. |
| Side effects on scanned servers | Metadata only; tools are never invoked. |
| Running untrusted code | The hosted scanner only scans remote URLs. stdio scanning exists only in the internal CLI. |
| Abuse and cost | API Gateway throttling, per-IP hourly limit, scan dedupe, SQS `maxConcurrency`, AWS Budgets alerts. |
| Leaked credentials | CI deploys with GitHub OIDC. No AWS keys stored in GitHub. |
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
| `/report/[scanId]` | server | Score dial, category bars, issues with why/how to fix, tools table, badge snippet |
| `/rules` | server, data cached 1 h | Every rule with rationale and remediation |
| `/badge/[serverId]` | route handler, CDN cached 5 min | SVG badge for READMEs |

Pages that need the API render on request, so a website build never depends on the API being reachable.

## Roadmap

- AI rules (Claude API): description clarity, paraphrased prompt injection, overlapping tools. Results cached by `definitionsHash`.
- Hosted API for CI checks (fail a PR when the score drops), using API keys issued by the website.
- Sandboxed scans of npm/PyPI packages (fresh ECS Fargate task per scan, no inbound network).
- Public leaderboard and nightly rescans (EventBridge Scheduler).
