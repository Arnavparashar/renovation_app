# CLAUDE.md

Before every task, read:

1. [AGENTS.md](AGENTS.md): project facts, conventions, rules
2. [specs/PRD.md](specs/PRD.md): what we're building and why
3. [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md): take only the first `Todo` task

Follow the **Doc Update Protocol** in [AGENTS.md › Rules for agents](AGENTS.md#rules-for-agents): docs are updated in the same step as the code, never later.

**Database standing rule** ([AGENTS.md rule 9](AGENTS.md#rules-for-agents)): whenever you add or change a table, column, index, RLS policy, function, trigger, storage bucket or migration, update [docs/DATABASE.md](docs/DATABASE.md) in the same commit and add a row to its Change log (`date | migration file | what changed | why`). If the doc and the migrations disagree, the migrations are the truth: fix the doc and tell the owner. Never rely on the search path for extension objects; `scripts/db-replay-search-path.sh` must pass before any push. Every new table enables RLS **and** grants explicitly per role (docs/DATABASE.md §6.4); no default privileges.
