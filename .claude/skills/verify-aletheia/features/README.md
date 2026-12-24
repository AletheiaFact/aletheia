# Aletheia verification map

This directory is the maintained source for verifying what an Aletheia user sees and does in the web app. Read this index, then use the matching feature file as the recipe. When a change touches a feature that has no file yet, drive it anyway and add its file afterwards.

## Baseline preconditions

- An isolated stack started by `$ALETHEIA verify up` from the checkout under test, and `$ALETHEIA verify doctor` with no `FAIL` (`$SKILL` is this skill's folder, see SKILL.md).
- The database is empty except the four seeded users. Every journey creates the data it needs through the UI.
- Seeded users, one per role (`$ALETHEIA verify users`): `admin`, `fact-checker`, `reviewer`, `regular`. Journeys log in with `login("<role>")`.
- Captcha is off when `config.yaml` sets `captcha.provider: none` (doctor warns otherwise). With it on, review actions and forms wait for a reCAPTCHA click: ask the user to turn it off rather than clicking Google's widget.
- Unleash is not configured locally, so every feature flag is off.
- The browser runs in `pt-BR`, so the UI text is Portuguese.

## Driving conventions

- Drive the UI through `$ALETHEIA verify journey <file>`. Write one journey file per feature or acceptance check group.
- Prefer `page.getByTestId("<data-cy>")` (the test id attribute is `data-cy`), then ARIA roles and accessible names. Never use coordinates or DOM position.
- Name everything a journey creates with the `uid` helper (for example `` `Claim ${uid}` ``), so runs never collide.
- Log in through the login page with `login(role)`. Never set cookies, call `/api` directly, or stub responses to reach a state.
- Wait for an element or a response, never for a fixed time. A click that opens a page not compiled yet needs `{ timeout: 120_000 }`.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- Each `shot()` writes a screenshot and an ARIA snapshot of the same moment.
- A sequence, an animation, or a state that only exists mid-action needs `--video`, and `--gif` when it goes in a PR or chat.
- Prove a write with a second, read-only view: reload the page or open the item from a list.
- Report a check that cannot run locally with the reason and what was tried. Never report it as verified through another path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, then exactly four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with aletheia verify journey`, `Gotchas`. Keep implementation details out. Name only user paths, stable handles, required state, journey code and observable proof.

## Features

- [Auth](./auth.md): login, wrong password, logout, sign-up page, what each role sees in the user menu.
- [Screens](./screens.md): every main screen loads, as a visitor and as admin.
- [Personality](./personality.md): add a public figure from Wikidata, open their page.
- [Claim](./claim.md): create a speech or image claim, open its sentences.
- [Repository](./repository.md): browse, search and filter claims and fact-checks at `/claim`.
- [Fact-check review](./review-task.md): assign, write the report, send to a reviewer, publish.
- [Verification request](./verification-request.md): send a request, see it, edit it, follow it on the board.
