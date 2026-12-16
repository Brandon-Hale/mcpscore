# mcpscore

**Lighthouse for MCP servers.** Scan any [Model Context Protocol](https://modelcontextprotocol.io) server and get a score for quality, security, performance and spec compliance.

Example report:

```
my-server 1.2.0
13 tools, 7 resources, 4 prompts, protocol 2025-11-25

  Score  99/100 (A)
  quality       95
  security     100
  performance  100
  compliance   100

  warn   Tool "get-resource-reference" has undocumented parameters: resourceType.
```

> **Status:** early development, live at [mcpscore.vercel.app](https://mcpscore.vercel.app).
>
> This repository is public so the code can be viewed. It is **not open source**: the service is only available through the official website. See [LICENSE](LICENSE).

## What it checks

- **Security**: tool-poisoning patterns in descriptions, destructive tools that claim to be safe
- **Quality**: missing or vague descriptions, undocumented parameters, missing annotations
- **Compliance**: valid JSON Schemas, tool naming, duplicate names, protocol version, working resource and prompt lists
- **Performance**: context-window cost of the tool list, tool count, handshake latency
- **AI review** (advisory, does not change the score): Claude looks for paraphrased hidden instructions, misleading descriptions, and unclear or overlapping tools

Every server scanned on the site appears on the [leaderboard](https://mcpscore.vercel.app/leaderboard), ranked by its latest score.

Full list: [docs/rules.md](docs/rules.md). The scanner only reads metadata. It never calls your tools.

Find servers by name (searched in the official MCP Registry), or enter a domain or URL. Given just a domain, mcpscore tries the usual endpoints (`/mcp`, `/sse`) for you. Both current Streamable HTTP and legacy SSE servers are supported.

## Project structure

```
apps/web        Website (Next.js, MUI), deployed to Vercel
apps/api        AWS Lambda handlers, plus a local mock API for development
packages/core   Scanner engine (rules, scoring, report schema)
packages/cli    Internal CLI used for development and testing
infra           AWS CDK stack (API Gateway, Lambda, SQS, DynamoDB, S3, SSM)
docs            Architecture, API contract and rule reference
```

The website and backend are independent: they share no code and talk only over the HTTP API in [docs/api.md](docs/api.md).

See [docs/architecture.md](docs/architecture.md) for the full design, including the security model.

## Development

Requires Node.js 24+ and pnpm 10.

```bash
pnpm install
pnpm build
pnpm test
```

Run the website locally against the mock API (no AWS needed), in two terminals:

```bash
pnpm dev:api
```

```bash
cp apps/web/.env.example apps/web/.env.local && pnpm dev:web
```

Then open http://localhost:3000. The mock API also serves three demo MCP servers (good, sloppy and malicious) at http://localhost:4100. To include the AI review locally, set `ANTHROPIC_API_KEY` before `pnpm dev:api`.

Synthesise the AWS infrastructure without deploying:

```bash
pnpm synth
```

## Feedback

Bug reports and rule ideas are welcome as issues. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

All rights reserved. The source is published for viewing only; see [LICENSE](LICENSE).
