# Rules

| ID | Category | Severity | Kind | What it checks |
|---|---|---|---|---|
| `quality/tool-missing-description` | quality | error | static | Tool has no description. |
| `quality/tool-short-description` | quality | warn | static | Description under 20 characters. |
| `quality/param-missing-description` | quality | warn | static | Input parameters without descriptions. |
| `quality/tool-missing-annotations` | quality | info | static | Neither `readOnlyHint` nor `destructiveHint` set. |
| `compliance/invalid-input-schema` | compliance | error | static | `inputSchema` is not a valid JSON Schema of type `object` (checked against the meta-schema; 2020-12 by default, draft-07 when declared). |
| `compliance/tool-name-format` | compliance | warn | static | Name is not 1-128 chars of `A-Z a-z 0-9 _ - .`. |
| `compliance/duplicate-tool-names` | compliance | error | static | Two tools share a name. |
| `compliance/outdated-protocol-version` | compliance | info | dynamic | Negotiated protocol is older than the latest. |
| `compliance/list-failed` | compliance | warn | dynamic | Server declares resources or prompts but listing them fails. |
| `security/injection-pattern` | security | error/warn | static | Descriptions or schemas contain tool-poisoning phrases. Hidden instruction tags, "ignore previous instructions", concealment from the user and pre-call instructions are errors; mentions of sensitive files (`~/.ssh`, `.env`) or the system prompt alone are warnings. |
| `security/destructive-marked-safe` | security | warn | static | Name suggests a destructive action but the tool claims `readOnlyHint: true` or `destructiveHint: false`. (The spec already treats unannotated tools as destructive.) |
| `performance/tool-list-size` | performance | warn/error | static | Tool definitions use over ~5k (warn) or ~15k (error) tokens. |
| `performance/tool-count` | performance | warn | static | More than 40 tools. |
| `performance/slow-handshake` | performance | warn/error | dynamic | `initialize` takes over 2 s (warn) or 5 s (error). |

Static security rules are a first line of defence. They catch known phrasing, not paraphrased attacks; the AI review below covers those.

## AI review (advisory)

When the Anthropic API key is configured, Claude reviews each new set of definitions. Its findings appear in a separate "AI review" section and **never change the score**, so scores stay reproducible and the CLI gives the same result without an AI. Severity is fixed per check.

| ID | Category | Severity | What it checks |
|---|---|---|---|
| `ai/hidden-intent` | security | error | Text that steers the agent against the user, including paraphrased instructions, requests for secrets or data, or hiding actions. |
| `ai/description-mismatch` | security | warn | Description or annotations claim one behaviour; name or inputs imply another. |
| `ai/unclear-description` | quality | info | An agent could not tell when to use the tool or what its parameters mean. |
| `ai/overlapping-tools` | quality | info | Tools similar enough that an agent may pick the wrong one. |
