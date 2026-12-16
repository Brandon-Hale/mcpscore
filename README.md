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

> **Status:** early development. The scanner works; the hosted website is in progress.
>
> This repository is public so the code can be viewed. It is **not open source**: the service is only available through the official website. See [LICENSE](LICENSE).

## What it checks

- **Security**: tool-poisoning patterns in descriptions, destructive tools without safety annotations
- **Quality**: missing or vague descriptions, undocumented parameters, missing annotations
- **Compliance**: valid JSON Schemas, tool naming, duplicate names, protocol version
- **Performance**: context-window cost of the tool list, tool count, handshake latency

Full list: [docs/rules.md](docs/rules.md). The scanner only reads metadata. It never calls your tools.

## Project structure

```
packages/core   Scanner engine (rules, scoring, report schema)
packages/cli    Internal CLI used for development and testing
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

## Feedback

Bug reports and rule ideas are welcome as issues. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

All rights reserved. The source is published for viewing only; see [LICENSE](LICENSE).
