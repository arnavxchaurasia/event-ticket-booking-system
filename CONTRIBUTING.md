# Contributing

## Commit discipline — strict Red-Green-Refactor
1. Write failing test(s) first → commit `test(scope): <behavior> (RED)`
2. Minimum code to pass → commit `feat(scope): <behavior> (GREEN)`
3. Optional cleanup, tests still green → `refactor(scope): <what>`
Never combine RED and GREEN. Never squash these.

## AI co-authorship (mandatory)
Every AI-assisted commit ends with two blank lines then:
`Co-authored-by: <Tool Name> <AI@users.noreply.github.com>`

## AI chat logs
Export each build session's RAW, UNEDITED transcript into `prompts/`.
Do not summarise or edit it.

## Architecture
See docs/API-CONTRACT.md (conventions) and docs/WORKORDERS.md (backlog).
Domain layer is pure TypeScript — no framework imports.
