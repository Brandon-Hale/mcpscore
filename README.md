# mcpscore

**Lighthouse for MCP servers.** Scan any [Model Context Protocol](https://modelcontextprotocol.io) server and get a score for quality, security, performance and spec compliance.

```bash
npx mcpscore https://your-server.example.com/mcp
```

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

> **Status:** early development. The CLI and scanner work; the hosted web app is in progress.

## What it checks

- **Security**: tool-poisoning patterns in descriptions, destructive tools without safety annotations
- **Quality**: missing or vague descriptions, undocumented parameters, missing annotations
- **Compliance**: valid JSON Schemas, tool naming, duplicate names, protocol version
- **Performance**: context-window cost of the tool list, tool count, handshake latency

Full list: [docs/rules.md](docs/rules.md). The scanner only reads metadata. It never calls your tools.

## CLI usage

```bash
# Remote server (Streamable HTTP)
npx mcpscore https://example.com/mcp

# Local server over stdio (runs the command on your machine)
npx mcpscore -- node ./build/index.js

# Fail CI if the score drops below 80
npx mcpscore --min-score 80 https://example.com/mcp

# Full JSON report
npx mcpscore --json https://example.com/mcp
```

## Project structure

```
packages/core   Scanner engine (rules, scoring, report schema)
packages/cli    The `mcpscore` CLI
apps/api        AWS Lambda handlers for the hosted scanner
infra           AWS CDK stack (API Gateway, Lambda, SQS, DynamoDB, S3)
docs            Architecture and rule reference
```

See [docs/architecture.md](docs/architecture.md) for the full design, including the security model.

## Development

Requires Node.js 24+ and pnpm 10.

```bash
pnpm install
pnpm build
pnpm test
```

Synthesise the AWS infrastructure without deploying:

```bash
pnpm synth
```

## Contributing

New rules are the easiest way to contribute. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE)
