# Screens

Every main screen of the web app opens and shows its content, for a visitor and for a logged-in admin. This is the proof for a refactor or for a change to a shared component (header, footer, layout, theme, API client): nothing else broke.

## Sub-features

- `screens-public` opens the 11 public screens: home, login, sign-up, personality list, claim list, verification request list, sources, about, privacy policy, code of conduct, supportive materials.
- `screens-admin` opens 5 screens that need a login: kanban and profile (any logged-in user), admin, admin badges and admin namespaces (admin only).

## How to get to it (user POV)

- Header links: `Institucional` (menu with about, privacy policy, code of conduct, supportive materials), `Repositório` (menu), `Denúncias`, `Eventos`, `Minha conta`.
- `Eventos` always shows, but `/event` needs the `enable_events_feature` flag: locally it sends the user back to the home page.
- The footer links only to `/about` and its sections. Nothing in the header or footer links to `/source`.
- The admin items in the `Minha conta` menu once logged in as admin.

## Driving it with aletheia verify journey

Preconditions:

- `$ALETHEIA verify doctor` has no `FAIL`. An empty database is fine: each screen has a handle that also shows when it has no data.

- **Shipped journey.** Run `$ALETHEIA verify journey $SKILL/journeys/smoke.mjs`. It takes about 3 minutes on a fresh stack, because `yarn dev` compiles each page on its first visit.
- **Each screen.** `page.goto(path)` answers below 400 and the screen's handle is visible. The handles are in the journey: for example `/` shows the button `Ver checagens recentes`, `/personality` the link `Incluir personalidade`, `/claim` the tab `testRepositoryClaimsTab`, `/admin` the heading `Área administrativa`.
- **Failures do not stop the run.** A screen that fails marks its step `failed`, the run goes on, and the journey fails at the end with the list of failed screens.
- **Not in the journey.** These screens exist and are not opened by `smoke.mjs`; add them to a task journey when a change touches them:
  - public: `/search`, `/committee-invitation` (only when the deployment config `committee.show` is on), `/unauthorized`;
  - logged in: `/claim/create`, `/personality/search`, `/source/create`, `/verification-request/create` (fact-checker or above);
  - admin: `/admin/claim-edit?claimId=<id>`;
  - behind the events flag: `/event`, `/event/create`.
- **Proof.** One full-page screenshot and one ARIA snapshot per screen. Compare `console.log` and `network.log` with the same run on the base branch: a new error is a finding.

## Gotchas

- Baseline noise on every page with the header: `404 GET /api/notification/token/` (the notification menu asks for tokens before it knows the user id) and React dev warnings in `console.log`. Report only what is new against the base branch.
- After many compiled pages the dev server runs out of heap (`JavaScript heap out of memory` in `$ALETHEIA verify logs`, then `ERR_CONNECTION_REFUSED` and doctor fails on port 3000). The default 4 GB lasted about 15 pages; the 8 GB that `aletheia verify up` gives (`VERIFY_NODE_HEAP_MB`) lasted the smoke journey plus five feature journeys, about 15 minutes. When it happens, `$ALETHEIA verify down`, `$ALETHEIA verify up`, and rerun the journey that failed.
- With data, the home page also shows personality cards (`testSeeMorePersonality`). On an empty database it does not, so the journey uses the hero button.
- `/verification-request` throws React hydration errors (`Hydration failed because the initial UI does not match what was rendered on the server`) in `yarn dev` for logged-in users, of any role. As a visitor (the smoke journey) it does not. This is a known product bug, also seen in a production build: report it only if it changes.
- The cookie banner (`Aceitar`) stays at the bottom of the window and shows over the middle of full-page screenshots. It does not block clicks.
