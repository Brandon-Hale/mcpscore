# Rules

| ID | Category | Severity | Kind | What it checks |
|---|---|---|---|---|
| `quality/tool-missing-description` | quality | error | static | Tool has no description. |
| `quality/tool-short-description` | quality | warn | static | Description under 20 characters. |
| `quality/param-missing-description` | quality | warn | static | Input parameters without descriptions. |
| `quality/tool-missing-annotations` | quality | info | static | Neither `readOnlyHint` nor `destructiveHint` set. |
| `compliance/invalid-input-schema` | compliance | error | static | `inputSchema` is not a valid JSON Schema of type `object`. |
| `compliance/tool-name-format` | compliance | warn | static | Name is not 1-128 chars of `A-Z a-z 0-9 _ - .`. |
| `compliance/duplicate-tool-names` | compliance | error | static | Two tools share a name. |
| `compliance/outdated-protocol-version` | compliance | info | dynamic | Negotiated protocol is older than the latest. |
| `security/injection-pattern` | security | error | static | Descriptions or schemas contain tool-poisoning phrases (hidden instruction tags, "ignore previous instructions", references to `~/.ssh` etc.). |
| `security/destructive-unannotated` | security | warn | static | Name suggests a destructive action but `destructiveHint` is not `true`. |
| `performance/tool-list-size` | performance | warn/error | static | Tool definitions use over ~5k (warn) or ~15k (error) tokens. |
| `performance/tool-count` | performance | warn | static | More than 40 tools. |
| `performance/slow-handshake` | performance | warn/error | dynamic | `initialize` takes over 2 s (warn) or 5 s (error). |

Static security rules are a first line of defence. They catch known phrasing, not paraphrased attacks; the planned AI rules cover those.
