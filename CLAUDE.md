# CLAUDE.md

The project instructions are shared by every agent and live in `AGENTS.md`, imported here:

@AGENTS.md

Everything below is specific to Claude Code and its skills.

## Health Stack

- typecheck: tsc --noEmit (frontend)
- lint: eslint . (frontend) | ruff check + ruff format --check (backend)
- test: npm run test -- frontend (vitest) | pytest (backend)
- deadcode: n/a
- shell: n/a

## Skill routing

When the user's request matches an available skill, invoke it via the Skill tool. When in doubt, invoke the skill.

Key routing rules:
- Product ideas/brainstorming → invoke /office-hours
- Strategy/scope → invoke /plan-ceo-review
- Architecture → invoke /plan-eng-review
- Design system/plan review → invoke /design-consultation or /plan-design-review
- Full review pipeline → invoke /autoplan
- Bugs/errors → invoke /investigate
- QA/testing site behavior → invoke /qa or /qa-only
- Code review/diff check → invoke /review
- Visual polish → invoke /design-review
- Ship/deploy/PR → invoke /ship or /land-and-deploy
- Save progress → invoke /context-save
- Resume context → invoke /context-restore
- Author a backlog-ready spec/issue → invoke /spec
