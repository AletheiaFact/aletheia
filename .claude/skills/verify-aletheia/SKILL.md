---
name: verify-aletheia
description: Prove an Aletheia change works in the real web app, the way a user would use it. Installs and runs an isolated local stack (MongoDB, Ory Kratos/Hydra, LocalStack, yarn dev), has other agents review the PR first, then drives the browser with Playwright as visitor, admin, fact-checker, reviewer or regular user (logging in through the login page), and saves screenshots, ARIA snapshots, video/GIF and logs. Use it to verify an issue, PR or spec, to test a screen or flow, to take screenshots or a video of Aletheia, or before calling any Aletheia change done.
---

# Verify Aletheia

This skill turns "it should work" into evidence. It runs the checkout under test on an isolated stack, drives the web app at `http://localhost:3000` through the same screens a user touches, and keeps the proof in `~/ev/`.

The primary surface is the web app (Next.js pages served by NestJS). Other surfaces exist and are not driven here: the REST API under `/api` (prove it through the screen that calls it), the MCP server, the WhatsApp/Instagram chatbots, and the collaborative-editor websocket server (`config.websocket.*.yaml`, not started by the stack).

**Paths.** `$SKILL` below is the absolute path of the folder that holds this file, for example `/path/to/aletheia/.claude/skills/verify-aletheia`. Set it once in each shell command. `aletheia verify up` and `aletheia verify doctor` act on the checkout of the current directory, so always `cd` into the checkout under test (often a worktree) first. A PR worktree may not contain this skill, or an older copy: run the scripts from the main checkout's copy anyway. `$ALETHEIA` is the CLI of the same checkout. Set both as separate statements in each shell command: `SKILL=<this folder>; ALETHEIA="$SKILL/../../../aletheia"`. Do not use the `aletheia` on `PATH` for these commands: it may belong to a branch without `verify`. The scripts behind `aletheia verify` are in `scripts/verify/`.

## Workflow

Follow these steps in order. Do not skip the review gate, and do not write checks or drive the app before it passes.

1. **Read the request.** Collect what was asked:
   - Issue: `gh issue view <n> --comments`.
   - PR: `gh pr view <n> --comments`, the issues it closes, and `gh pr diff <n>`.
   - Spec: the `.specs/` or `docs/` file it names.
   - Check a PR out in its own worktree (this works for fork PRs too): `git worktree add --detach .worktrees/pr-<n> && cd .worktrees/pr-<n> && gh pr checkout <n> --detach`.
2. **Review gate.** Other agents review the change before you test it. See [Review gate](#review-gate).
3. **Write the checks** in `~/ev/<task>/checks.md` (`<task>` is short, such as `pr-2761` or `issue-1331`). One bullet per check: the user-visible behavior, the role, the expected result. Add the negative checks (a role that must not see or do it) and the behaviors the reviewers listed. When the request has no written criteria, derive them from the PR text and diff and mark them `derived`.
4. **Launch** the stack: `cd <checkout under test> && $ALETHEIA verify up`.
5. **Doctor:** `$ALETHEIA verify doctor` must show no `FAIL`.
6. **Drive** each check with a journey, logging in as the role the check names: `$ALETHEIA verify journey <file> --task <task>`.
7. **Evidence:** screenshots for states, video or GIF for sequences. See [Evidence](#evidence).
8. **Clean up:** `$ALETHEIA verify down`. The evidence stays.
9. **Report** each check as passed, failed or not verifiable, with its evidence paths. See [Report](#report).

If verification finds a bug and you fix it, the fix goes through the review gate again, then rerun the journeys it touches.

## Review gate

Every PR is reviewed by other agents before it is tested and before its checks are written, whether you wrote it or not.

- **Who.** Spawn fresh agents with the `Agent` tool (not forks, so they do not share your conclusions), `subagent_type: "general-purpose"`. Take models from the `interrogate reviewers` line of `pstack-models.md` in the Claude config's `rules/` folder (`$CLAUDE_CONFIG_DIR/rules/`, by default `~/.claude/rules/`): each entry `<model> <effort>` maps to `model` and `effort`, and `inherit-parent` means omit `model`. Without that line use `model: "opus"`, `effort: "high"`. Spawn one reviewer per entry, in parallel, when the change touches auth, roles, the review workflow, migrations or data deletion; otherwise one reviewer with the first entry. The `code-review` skill at `high` counts as one reviewer.
- **Brief.** Give each reviewer the request text (issue, spec or PR description), the diff command (`gh pr diff <n>` or `git diff <base>...HEAD`), and the pointers in `CLAUDE.md` and `server/CLAUDE.md`. Ask for three lists: bugs that break the request, acceptance criteria the diff misses, and the user-visible behaviors and roles to verify, including what must not happen. Do not send your own conclusions.
- **Triage.** Check each finding in the code. Fix the real ones in your own change. In someone else's PR, list them in the report and fix only when asked. After fixes, review again until a pass has no real finding.
- **Record.** Put the reviewers, their findings and what happened to each at the top of `checks.md`.

## Launch

Run `cd <checkout under test> && $ALETHEIA verify up` with a Bash timeout of 600000 ms, or in the background: a first `yarn install` in a new worktree takes minutes. It:

1. refuses when the stack's ports (3000, 27017, 4433, 4434, 4436, 4437, 4444, 4445, 5555, 4510-4559, 4566) are busy, and prints who holds them;
2. refuses when a stack is already up for another checkout;
3. copies missing gitignored files (`.env`, `config.yaml`, `config.seed.yaml`, `config/localConfig.ts`, `migrate-mongo-config.ts`) from the main checkout; `verify down` removes those copies;
4. starts MongoDB, Kratos, Hydra, Mailslurper and LocalStack as compose project `aletheia-verify`, with empty data in `~/.local/state/aletheia-verify/data`;
5. runs `yarn install --immutable`, checks that `config.yaml` and `migrate-mongo-config.ts` point at these local containers, then `yarn migrate` and `yarn build-nest`;
6. seeds one user per role (`admin`, `fact-checker`, `reviewer`, `regular`) with fresh random passwords in `~/.local/state/aletheia-verify/users.json`, into the database and Ory that `config.yaml` names;
7. starts `yarn dev` in the background (log: `$ALETHEIA verify logs`) and waits until `/api/health` answers and the home page renders.

It takes about 1 minute with `node_modules` and Docker images in place. It is ready when it prints `stack up: http://localhost:3000` and the users. It never touches the developer's compose project `aletheia` or `./data`. If it failed or was cut off, run `$ALETHEIA verify down` before trying again.

When ports are busy, the developer's own stack is usually running. Do not stop it. Ask the user whether to stop it (`aletheia down`) or to drive it in [shared mode](#shared-mode).

`yarn dev` reloads server code and pages on save. New migrations, dependencies or config files need `aletheia verify down` and `aletheia verify up`.

### Developer install (the human path)

This is how a person installs and runs Aletheia for daily work, and what a fresh clone needs before `aletheia verify up` can run.

1. Install Docker with Compose, Node `20.18.0` (`.node-version`), Yarn 3 (`corepack enable`), `curl`, `jq`, `lsof`, `ffmpeg`, and the GitHub CLI `gh` v2.99.0 or later (`gh --version`; older versions have no `--attach`).
2. `cp config.example.yaml config.yaml`, then edit it:
   - `ory.url: http://localhost:4433`, `ory.admin_url: http://localhost:4434`, `ory.admin_endpoint: admin`, `ory.schema_id: default`;
   - `ory.hydra.url: http://localhost:4445`, `ory.hydra.admin_endpoint: admin`;
   - `captcha: { provider: none }`, so forms work without reCAPTCHA;
   - delete the `feature_flag` block, which only holds placeholders.
3. `cp config.seed.example.yaml config.seed.yaml`, then set `db.connection_uri: mongodb://localhost/Aletheia`, the same `ory` values, and the seed user's password.
4. `cp migrate-mongo-config-example.ts migrate-mongo-config.ts`, then set `url: "mongodb://localhost:27017/?replicaSet=rs0&directConnection=true"` and `databaseName: "Aletheia"`.
5. `./aletheia` links the CLI into `~/.local/bin`.
6. `aletheia -i` starts the containers, runs `yarn install`, `yarn migrate` and `yarn seed`.
7. `aletheia -r` starts `yarn dev`. Open `http://localhost:3000` and log in with the seed user.
8. `aletheia -d` stops it. `aletheia -i -f` erases local data first and asks to confirm. Never run it in a verification.

See `docs/aletheia-cli.md` for every flag.

## Doctor

`$ALETHEIA verify doctor` is read-only. Run it after `up`, before a journey, and whenever something looks off. It checks that the stack runs the checkout you are in, that `yarn dev` is alive and owns port 3000, `/api/health`, the home page, Kratos, MongoDB, the seeded admin in Kratos, and that the config points at the local containers. It prints the branch and commit launched and the current ones, and warns when HEAD moved or captcha is on. Exit code 0 means worth driving.

## Drive

Write a journey file: an ES module whose default export drives the app. Keep task journeys in `~/ev/<task>/journeys/`; reuse and extend the shipped ones in `$SKILL/journeys/`.

```js
// ~/ev/pr-2761/journeys/home-cards.mjs
export default async ({ page, expect, step, shot, field, login, logout, note, uid, users }) => {
    await step("Admin logs in", () => login("admin"));
    await step("The home page shows the new card", async () => {
        await page.goto("/");
        await expect(page.getByTestId("testSeeMorePersonality")).toBeVisible();
    });
    await shot("home-with-card");
};
```

Run it: `$ALETHEIA verify journey ~/ev/pr-2761/journeys/home-cards.mjs --task pr-2761 --video`.

| Helper | What it does |
| --- | --- |
| `page`, `context`, `expect` | Playwright page and context (base URL set, locale `pt-BR`, 1280x800) and Playwright `expect` with a 30 s timeout. |
| `step(title, fn)` | Runs one user action, logs it, and captions it in the video. A throw fails the journey. |
| `shot(name, { fullPage })` | Saves `NN-name.png` and `NN-name.aria.yml` of the same moment. Full page by default. |
| `field(dataCy)` | The input or textarea behind a `data-cy`, also when MUI puts the `data-cy` on a wrapper. |
| `login(role)`, `logout()` | Log in through the header menu and login page as `admin`, `fact-checker`, `reviewer` or `regular`; log out the same way. |
| `uid` | A short run id, such as `v261217205530k3`. Put it in everything the journey creates. |
| `users` | Name, email and role of each seeded user (no passwords). |
| `note(text)` | Adds an observation to `summary.json`. |

Rules for driving:

- Use the user's path: the screens, buttons and forms a user touches. Never set cookies, call `/api` directly, or stub a response to reach a state. A check that needs that is not verifiable: say so.
- Log in through `login(role)` whenever the feature needs a logged-in user, as the role the check names. Check what other roles must not see by logging in as them, or by staying logged out.
- Find elements by `data-cy` (`page.getByTestId`), then ARIA role and name. Never by coordinates or DOM position. A missing handle is a finding; add one in product code only when the task changes that code.
- Wait for elements or responses, never for a fixed time. `page.goto` allows 120 s (first visits compile the page). A click that navigates gets the 30 s default and waits for the new page to start loading, so on a page not compiled yet pass `{ timeout: 120_000 }` to the click and to the `expect(page).toHaveURL` after it.
- Prove a write from a second view: reload, or open it from a list.
- Each feature's recipe, handles and traps are in `$SKILL/features/`. Read `features/README.md` first.

`aletheia verify journey` flags: `--task NAME` (evidence in `~/ev/NAME/`), `--out DIR`, `--video`, `--gif` (also makes the video), `--headed`, `--viewport 390x844` (mobile), `--locale en`, `--base-url URL`, `--shared`. It prints `PASSED` or `FAILED`, the error counts, a digest of uncaught errors and failed requests, and the artifact paths.

## Evidence

Each run writes a new folder, `~/ev/[<task>/]<YYMMDD-HHMMSS>-<journey>/`; a run never overwrites another:

- `NN-<name>.png` and `NN-<name>.aria.yml`: what the user saw, as an image and as text.
- `video.mp4` with `--video`, plus `video.gif` with `--gif`. A caption names the current step.
- `summary.json`: pass or fail, steps with times, notes, error counts, artifact paths.
- `console.log`, `network.log`: browser errors and failed same-origin requests.
- `server.log`: the app log lines written during the run.
- `journey.mjs`: the exact journey that produced it.
- `FAILED.png` when the journey failed.

Seeded passwords and anything typed into a password field are replaced by `********` in every file.

Proof standards:

- Capture the action and the resulting state, not only the final screen.
- Record a video when screenshots cannot show the behavior: a sequence of three or more dependent actions, more than one role or login, an animation or transition, a loading or temporary state (toast, spinner, debounce), or a bug reproduction. Add `--gif` when the proof goes in a PR or chat. Still `shot()` the key states: stills are searchable and the ARIA snapshot is text proof.
- Check side effects, not only the screen: the record on reload, the email in Mailslurper (`http://localhost:4436`), the file in LocalStack.
- Look at what you capture. Open the screenshots and a few video frames (`ffmpeg -ss <s> -i video.mp4 -frames:v 1 frame.png`) before calling a check passed.
- A `PASSED` run can still hide a problem: read the digest. A new uncaught error or a 5xx is a finding. `404 GET /api/notification/token/` and React dev warnings show on every page: they are noise. The runner already leaves out the visitor's `whoami` 401 and requests cancelled by navigation.
- When a check is "nothing else changed", compare with the base branch, one stack at a time:
  1. `$ALETHEIA verify down`
  2. `git worktree add --detach .worktrees/base origin/<base branch> && cd .worktrees/base && $ALETHEIA verify up`
  3. `$ALETHEIA verify journey <same journey> --task <task>-base`
  4. `$ALETHEIA verify down`, then `cd` back and `git worktree remove .worktrees/base`

## Cleanup

`$ALETHEIA verify down` stops the process group it started (only if it still runs in the stack's checkout), removes the `aletheia-verify` containers, volumes and networks, deletes its data and state files, and removes the config files it copied (unless they changed since). It works after the worktree is gone, but run it before removing the worktree. It never deletes `~/ev/` or anything in its state folder that it did not create. Run it after every run, also after a failed `up`. Never kill processes by name, and never run `aletheia down` during a verification: it kills whatever listens on port 3000.

## Report

- Reply in the user's language. One short line per check: passed, failed (what happened instead), or not verifiable (why, and what was tried).
- One line on the review gate: reviewers, findings, what was fixed.
- Then the evidence: full absolute paths, one per line, no markdown links (they open with ctrl+click in the terminal).
- Put the GIF or video first for flows, then the key screenshots.
- No test counts once the user has approved the screens.
- For a PR, also post the report as a PR comment with the evidence attached (on someone else's PR, ask first). First check that `gh --version` is v2.99.0 or later. An older `gh` has no `--attach`: ask the user to upgrade it, and give the evidence paths instead. `gh` uploads images and videos, up to 50 files per command, and puts each file at its `![alt](./file.png)` reference in the body or at the end:

  ```bash
  gh pr comment <n> --body-file ~/ev/<task>/report.md \
    --attach ~/ev/<task>/<run>/video.gif \
    --attach "$HOME/ev/<task>/<run>/03-fact-checker-report-form.png#Fact-checker sees the report form"
  ```

  GitHub refuses images and GIFs over 10 MB: attach `video.mp4` instead of a larger GIF.

  `gh` does not replace a `![alt](./file.png)` reference inside an HTML block such as `<details>`: it adds the image at the end and leaves the broken reference. Keep image references outside HTML blocks, or fix the comment afterwards with `gh api -X PATCH repos/<owner>/<repo>/issues/comments/<id> -F body=@<file>`.

## Shared mode

When the user asks to verify on their running stack, or chooses it when ports are busy: do not run `aletheia verify up` or `down`, and pass `--shared` to `aletheia verify journey`. It logs in as `VERIFY_EMAIL` and `VERIFY_PASSWORD` when set, otherwise as the first user of the checkout's `config.seed.yaml`, under the role name `admin`. Other roles are not available. What the journey creates stays in the developer's database, so name it with `uid`. `server.log` is not captured.

## Helpers

| Command | Use |
| --- | --- |
| `$ALETHEIA verify up` | Start the isolated stack for the checkout of the current directory. |
| `$ALETHEIA verify doctor` | Read-only health check; exit 0 means drive it. |
| `$ALETHEIA verify users` | Seeded users: role, email, name. |
| `$ALETHEIA verify logs [n]` | Last `n` lines of the `yarn dev` log. |
| `$ALETHEIA verify down` | Remove everything `up` created; keep the evidence. |
| `$ALETHEIA verify journey <file> [flags]` | Run a journey; installs Playwright 1.65.2 in `~/.cache/aletheia-verify/` on first use. |
| `$SKILL/journeys/login.mjs` | Auth: wrong password, login, logout. |
| `$SKILL/journeys/roles.mjs` | What each role sees in the user menu and the float button; pages a visitor or `regular` user cannot open. |
| `$SKILL/journeys/smoke.mjs` | Every main screen loads, as visitor and admin (about 3 minutes). |
| `$SKILL/journeys/personality-claim.mjs` | Add a personality from Wikidata, create a speech claim, open a sentence. |
| `$SKILL/journeys/repository.mjs` | Speech and image claims, then `/claim` tabs, a filter and an empty search. |
| `$SKILL/journeys/review-assign.mjs` | Admin assigns a fact-check; the fact-checker sees the report form. |
| `$SKILL/journeys/review-publish.mjs` | The whole fact-check: assign, report, send to the reviewer, publish, visitor view. |
| `$SKILL/journeys/verification-request.mjs` | Fact-checker creates a request and sees the board; admin edits it. |
| `$SKILL/journeys/lib/claim.mjs` | `addPersonality()`, `createSpeechClaim()` and `createImageClaim()` for journeys that need a claim. |
| `scripts/verify/config.cjs` | Used by `aletheia verify up`: checks the config and writes the seed file. |

## Gotchas

- One stack per machine: the ports are fixed in `docker-compose.yaml` and `config.yaml`. Verify one checkout at a time.
- In a new worktree, `aletheia verify up` runs `yarn install --immutable`. If it fails because `yarn.lock` is out of date, that is a finding in the PR, not a reason to drop `--immutable`.
- Every feature flag is off locally (no Unleash). A check behind a flag is not verifiable here unless the user provides a `feature_flag` config.
- Not available locally: notifications (Novu), WhatsApp and Instagram chatbots, Umami. AI features need a working `llm` key in `config.yaml`.
- The server calls the real Wikidata API when adding personalities. Without internet that check is not verifiable.
- The UI runs in `pt-BR`: assert on Portuguese text, or pass `--locale en` and assert on English.
- Logged in, pages with the float button show a one-time tutorial dialog. `login()` closes it, and the runner closes it again whenever it blocks an action. A journey that verifies the tutorial calls `page.removeLocatorHandler(page.getByTestId("testButtonTutorialOk"))` and logs in by hand.
- After many compiled pages the dev server can run out of memory (`JavaScript heap out of memory` in `aletheia verify logs`, then connection refused and doctor fails on port 3000). `aletheia verify up` gives it 8 GB, which lasted the smoke journey plus five feature journeys (about 15 minutes). When it happens, `down` and `up` (or raise `VERIFY_NODE_HEAP_MB` first), then rerun the journey that failed.
- `aletheia verify up` sends `yarn dev` to the background with its own process group. Stop it only with `aletheia verify down`.
- In a new worktree (seen on a `stage` worktree for the base comparison), `yarn dev` can restart forever: each start rewrites `dist/.next/package.json`, which nodemon watches. `aletheia verify up` then times out on `/api/health` and `aletheia verify logs` shows `[nodemon] restarting due to changes` again and again. Put an untracked `nodemon.json` with `{ "ignore": ["dist/.next/**"] }` in that worktree, `down`, `up`, and delete the file before removing the worktree.
- Two claims with exactly the same content share their sentences' fact-check state: put `uid` in claim content.
