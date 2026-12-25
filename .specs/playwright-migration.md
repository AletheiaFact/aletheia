# Cypress to Playwright migration

## Decision

- Move the browser end-to-end tests from Cypress to Playwright. Team
  decision, 2026-12-09.
- Memory is not the reason. The Cypress jobs peaked at 3.1 to 3.3 GiB on a
  16 GB runner, so the memory gate of the first plan is dropped.
- Move in small steps. Each step shows that the real screens load, not only
  that the tests pass.

## Inventory (2026-12-09)

- 13 spec files and 83 tests. 77 run today, 6 do not.
- Not run today: 4 of 5 footer tests (`it.only`), all 5 source tests
  (`describe.skip`) and 1 header test (`it.skip`). The port keeps the
  coverage that runs today. These stay open for the team to decide.
- `verificationRequest.cy.ts` has an `it` inside another `it`.
- Event and verification request tests reuse records made by earlier tests.
- Cypress retries once in CI, so a green run can hide a flaky first try.
  Playwright runs with no retries.
- Cypress ignores errors thrown in the page (`uncaught:exception` returns
  false). The Playwright smoke test fails on them.
- The jobs run on `ubuntu-24.04`.

## Milestones

### M1: foundation

- Playwright config, `yarn test:browser`, and a login step that saves the
  session for the other tests.
- A smoke test that opens each main screen and checks that it loads, with a
  screenshot of each one.
- The login spec ported with the same checks.
- A `playwright-run` CI job next to `cypress-run`, MongoDB only, not yet a
  deploy gate.
- Found: the verification request list throws React hydration errors on
  every load. Its smoke row is marked `fixme` until that is fixed.

### M2: port the specs in 4 groups

1. Auth: signup and deleteAccount (login is done in M1).
2. Navigation: header, footer, image, personality, wikidataFallback.
3. Content: repository, review, source.
4. Events and verificationRequest.

- With wikidataFallback, move the Wikimedia mock and its data out of
  `cypress/`.
- Turn the nested `it` into a normal test.
- Give tests that share records their own data, or run them as one flow.

### M3: replace the two Cypress browser jobs

- Add a Playwright job on FerretDB.
- Remove `cypress-run` and `cypress-run-ferretdb`, and make the Playwright
  jobs deploy gates.
- Keep the 3 Cypress component specs, their job and the Cypress dependency.

### Later

- Bombadil (antithesishq/bombadil): let it explore the UI on its own and
  check rules that must always hold.
- Lint: the ESLint config matches no `.ts` file today, so `yarn lint` only
  type-checks TypeScript. Fix the config, then lint the Playwright files.
