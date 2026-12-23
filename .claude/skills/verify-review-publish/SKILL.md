---
name: verify-review-publish
description: Exhaustive check that only an Admin, SuperAdmin or the task's assigned reviewer can publish a fact-checking review on the server. Run after any change to server/review-task (review-task.service.ts, review-task-effects.service.ts, review-task.controller.ts), to who may call POST api/reviewtask or PUT api/reviewtask/:data_hash, or to how roles are read from req.user.
---

# Verify: who can publish a review

## Property

- **Promise:** a fact-checking report is created, or a review task is stored as `published`, only if the logged-in user is Admin or SuperAdmin, or is the reviewer assigned to that task **in the database**.
- **Harm if broken:** anyone with a login, even role `regular`, can publish an unreviewed fact-check under the platform's name.

## Run

From the repo root (about 2 seconds, no containers, no Mongo):

```sh
npx vitest run --config .claude/skills/verify-review-publish/vitest.config.mts
```

Tool: Vitest from the repo's lockfile. It drives the real `ReviewTaskService` and `ReviewTaskEffectsService`; only the Mongoose model and the report/claim-review services are faked. Not part of `yarn test`, so a finding never breaks CI.

I chose this over TLA+ because the question is "does this function decide correctly for every input", not "can events interleave badly", and a hand-written model of a 10-line check would only restate it.

## Scope (what a pass means)

Every combination of: 6 roles x (no stored task, or 10 stored states x 3 stored reviewers: none / the user / someone else) x 3 request `reviewerId` values (absent / the user / someone else) x 2 entry points (`create()` = POST `api/reviewtask`, `update()` = PUT `api/reviewtask/:data_hash`), with the request asking for state `published`. 1098 cases.

Not covered: HTTP guards and pipes (global guards `SessionOrM2MGuard`, `NameSpaceGuard` hold no role check, read but not exercised live), `PUT api/reviewtask/save-draft`, comments, methodology rules, Request and Source report models, the browser-side `src/machines/reviewTask/permissions.ts`, and any request state other than `published`.

## Read the result

The test compares today's violations with `known-findings.json`. It prints each violation group with one example, then fails on:
- `NEW_VIOLATIONS`: your change opened a new hole. Real bug until proven otherwise.
- `KNOWN_BUT_NOT_REPRODUCED`: a known finding is gone. Good: confirm it was fixed on purpose, then update the baseline.
- `expected 0 to be greater than 0` on liveness: the check no longer sees Admin or the assigned reviewer publishing at all. Either you broke publishing (real bug) or the harness no longer reaches the code (modeling error: check the fake constructors against the real service constructor).

A modeling error looks like: every case rejected or every case published, a TypeError from the harness itself, or a constructor argument mismatch. A real bug has a counterexample you can replay by hand through the service.

Update the baseline only after confirming the change is intended: `UPDATE_KNOWN=1 npx vitest run --config ...` rewrites `known-findings.json`. Review the diff.

## Current findings

None. The baseline `known-findings.json` is empty: any violation is new.

History: the server used to read the reviewer from the request body, so any logged-in user could publish by sending their own id, and `POST` could start a task as `published` with no check. Fixed in `ReviewTaskService._assertCanPublish` (compares against the reviewer stored on the task; a new task may start as `published` only for an admin).

Proved the check can fail before the fix (scratch edits to the real service, reverted):
- a fix that compares against the stored reviewer and blocks non-admin creation: all 12 groups reported as `KNOWN_BUT_NOT_REPRODUCED`, and with an empty baseline it passes;
- the same fix with one role re-broken (`reviewer` trusts the body again): 2 `NEW_VIOLATIONS`;
- admin denied outright: liveness assertion fails.

## Coverage record

Code this verifies, last confirmed at the commit that last changed this file. Get it with `git log -1 --format=%h -- .claude/skills/verify-review-publish/SKILL.md`.

| File | Symbols |
| --- | --- |
| `server/review-task/mongo/review-task.service.ts` | `create`, `update`, `_publishReviewTask`, `_assertCanPublish` |
| `server/review-task/review-task-effects.service.ts` | `createReportAndClaimReview` |
| `server/review-task/review-task.controller.ts` | `POST api/reviewtask`, `PUT api/reviewtask/:data_hash` |
| `server/auth/ability/ability.factory.ts` | `Roles` |

Changed since then? Run `git diff $(git log -1 --format=%h -- .claude/skills/verify-review-publish/SKILL.md) -- server/review-task server/auth/ability/ability.factory.ts`. If it touches those symbols, rerun, and check the harness still matches: constructor arguments of the two services, how `req.user.role` is read, the `machine` body shape. Editing this file moves that commit forward, so edit it only after confirming the check describes the code at the new commit.

When you intentionally change the rule (for example a new role may publish), change `allowed()` in `publish-authorization.check.ts` with it, then update the baseline.
