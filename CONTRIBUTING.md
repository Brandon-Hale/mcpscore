# Contributing

## Setup

```bash
pnpm install
pnpm build
pnpm test
```

## Adding a rule

1. Add the rule to the matching file in `packages/core/src/rules/` (`quality.ts`, `security.ts`, `compliance.ts` or `performance.ts`) and to that file's exported list.
2. Rules must be pure: read only from `ctx.snapshot`, no network calls (AI rules are the planned exception).
3. Use the `finding()` helper so ids and categories stay consistent.
4. Add tests in `packages/core/test/rules.test.ts` covering a positive and a negative case.
5. Document it in `docs/rules.md`.

If a rule changes scores for existing servers, bump `SCORING_VERSION` in `packages/core/src/score.ts`.

## Pull requests

- Keep changes focused; one rule or fix per PR.
- `pnpm build && pnpm typecheck && pnpm test` must pass.
