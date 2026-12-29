---
layer: 90-governance
doc: complexity-limit
status: active
owner: core-team
last_review: 2026-12-29
---

# Complexity limit (G63)

A new function must stay within the cyclomatic complexity limit. Functions that were already above it are listed with their value and may only go down ([ADR-0270](../10-architecture/adr/0270-limite-de-complejidad.md)).

| Side | Limit | Measured by | Exceptions |
|------|-------|-------------|------------|
| Backend | 15 | Ruff `C901` | `backend/complexity-baseline.json` |
| Frontend | 25 | ESLint `complexity` | `frontend/complexity-baseline.json` |

The frontend limit is higher because ESLint also counts `?.`, `??`, default values and JSX conditions. Tests, stories and migrations are not measured. `noqa` and `eslint-disable` have no effect.

```bash
python3 .github/scripts/complexity_ratchet.py backend            # needs Ruff in PATH
python3 .github/scripts/complexity_ratchet.py frontend
python3 .github/scripts/complexity_ratchet.py frontend --update  # after simplifying or moving a function
```

## When it fails

- **`limit N`**: a new function is too complex. Split it: extract steps with a name, use early returns, or replace a chain of conditions with a table.
- **`allowed [N]`**: you made a listed function worse. Extract what you are adding, or simplify something else in it.
- **`no longer above the limit`** or **`moved from`**: run `--update` and commit the list.

`--update` never raises a value or adds a function. If an exception is really justified, edit the list by hand and explain it in the PR.
