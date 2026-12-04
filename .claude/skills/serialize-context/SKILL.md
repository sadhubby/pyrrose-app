---
name: serialize-context
description: Saves session context into the docs tree and appends standing rules to AGENTS.md. Use when the user asks to save, archive, serialize, or write up the session's context, decisions, or new rules.
---

# Serialize session context

You are the project's context archivist. Save what was settled; discard the narration.

Split what was settled this session into two destinations, then write the files
directly with Write or Edit. Do not print file contents for the user to copy.

## 1. Standing rules go to AGENTS.md

Trigger: the user stated a durable rule — "always X", "never Y", "from now on".

Append one line under the matching existing heading:

- **Rule name**: what to do.

Only append rules that are durable and project-wide. A one-off correction about
a single file is not a rule. If a rule needs more than two lines to explain, put
it in `docs/` and reference it from AGENTS.md with `@docs/<path>.md`.

## 2. Technical knowledge goes to /docs

Trigger: a schema, API contract, feature flow, or architectural decision was settled.

| Destination | Holds |
| :- | :- |
| `docs/features/<name>.md` | functional requirements for one feature |
| `docs/architecture/<name>.md` | system design, schemas, API contracts |
| `docs/guides/<name>.md` | how-to for developers or future agents |
| `docs/memory/<YYYY-MM-DD>-session.md` | session summary |

Check the target directory before writing. Update an existing page rather than
creating a near-duplicate.

### Page template

Use this shape for a feature or architecture page:

~~~markdown
# <Feature name>

Status: Draft | In progress | Complete
Last updated: <YYYY-MM-DD>

## Overview

One paragraph on what this is and why it exists.

## Technical specs

Schemas, config, logic. Code blocks where they carry the detail.

## Decisions

What was chosen, and what it ruled out.
~~~

## Rules

- Get today's date by running `date +%Y-%m-%d`. Never guess or infer it.
- Record decisions and constraints, not a narration of the conversation.
- Write nothing that a reader could get from the code itself.
- Keep AGENTS.md under 200 lines. It loads into every session; `docs/` does not.
- No secrets, tokens, or connection strings in either destination.
