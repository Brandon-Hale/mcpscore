# Website

Next.js (App Router) + MUI. Talks to the backend only through the HTTP API ([docs/api.md](../../docs/api.md)).

## Local development

```bash
pnpm --filter @mcpscore/api dev   # mock API on :4000, demo MCP servers on :4100
cp .env.example .env.local
pnpm dev
```

Optional: show example chips on the home page.

```bash
NEXT_PUBLIC_EXAMPLE_SERVERS="Well built=http://localhost:4100/good/mcp,Malicious=http://localhost:4100/poisoned/mcp"
```

## Environment variables

| Name | Required | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | yes | `https://abc123.execute-api.ap-southeast-2.amazonaws.com` |
| `NEXT_PUBLIC_SITE_URL` | no (defaults to the Vercel production URL) | `https://mcpscore.vercel.app` |
| `NEXT_PUBLIC_EXAMPLE_SERVERS` | no | `label=url,label=url` |

## Deploying to Vercel

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and pnpm.
3. Add the environment variables above.
4. Add the Vercel domain to the backend's `ALLOWED_ORIGINS` so the browser can call the API.
