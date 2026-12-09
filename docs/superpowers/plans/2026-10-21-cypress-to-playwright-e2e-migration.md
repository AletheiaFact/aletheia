# Cypress Browser E2E to Playwright Migration Plan

**Goal:** Reduce peak memory in the browser E2E CI jobs while preserving their coverage on MongoDB and FerretDB.

**Decision:** Pilot Playwright before replacing Cypress. Playwright does not guarantee lower memory use: each worker starts a browser, and the application, Ory, and database also consume memory. The migration proceeds only after a same-runner comparison shows a material improvement.

## Current state

- `cypress/e2e/tests/` has 10 browser specs with 59 declared tests. `cypress-run` and `cypress-run-ferretdb` in `.github/workflows/nodejs.yml` run them on separate `ubuntu-22.04` GitHub-hosted VMs. This public repository receives 16 GB RAM per standard Linux runner, so concurrent jobs do not share one VM's memory budget. The browser jobs run Cypress on the runner host; Ory and FerretDB use Docker services.
- Three Cypress component specs run in a separate job. They and the Cypress dependency remain after a browser-only migration. `yarn test:e2e` is a separate server-side Vitest project and must keep its current meaning.
- Cypress is pinned to 13.17.0. Its `experimentalMemoryManagement` option is available but not enabled in `cypress.config.ts`. Video and failure screenshots are already disabled. Recent failed browser-job logs inspected during planning contained no explicit OOM or process-kill marker, so the memory hypothesis needs measurement.
- The browser suite has migration hazards: `footer.cy.ts` contains `it.only`, source and one header test are currently skipped, `verificationRequest.cy.ts` declares an `it` inside another `it`, and event/verification-request tests share records across tests. Preserve intended assertions while repairing these structures.

## Inventory (2026-12-09)

Measured with grep on `cypress/e2e/tests/`. This corrects the Current state
section.

- 13 spec files, 83 tests reported by Cypress, 77 executed and 6 pending
  (the plan said 10 files and 59 tests). `auth/` has 2
  more files, and `deleteAccount` and `wikidataFallback` were missed.
- The jobs run on `ubuntu-24.04`, not 22.04.
- Not executed today: 4 of 5 footer tests (`it.only`), all 5 source tests
  (`describe.skip`), 1 header test (`it.skip`). So 77 tests run.
- `verificationRequest.cy.ts` line 122 has an `it` inside the `it` at line 57.
- Cypress retries once in run mode (`retries.runMode: 1`), so a green job hides
  flaky first attempts. The sampler now records them. Playwright runs with
  zero retries, so compare against first-attempt results, not final ones.

## Result: stopped at Phase 1 (2026-12-09)

Decided in advance with the owner: if the baseline peak is far below the
runner limit (under half of 16 GB), stop and keep Cypress.

Measured on PR #2755, one run per backend, `ubuntu24-20261129.29.1`, sampled
every 2s (runner total used memory, includes Cypress, the app, Ory and the
database):

| Job | Peak overall | Peak in test phase | Wall time |
| --- | --- | --- | --- |
| cypress-run (Mongo) | 3318 MiB | 3318 MiB | 252s |
| cypress-run-ferretdb | 3123 MiB | 3123 MiB | 304s |

- Peak is about 20% of the 16 GB runner, 2.4 times under the stop line.
- Largest processes at peak: Cypress main 0.9 to 1.0 GiB, Cypress renderer
  0.5 GiB, Node 0.4 GiB.
- First attempts: 77 passed, 6 pending (skipped), 0 failed, 0 retries used.
- Caveat: one run each, 2s sampling, so a spike shorter than 2s is not seen.
  The margin is large enough that this does not change the decision.

Phases 2 and 3 are dropped. Playwright could not save a meaningful amount of
memory here, and the 20% relative gate would be measuring noise. Reopen only
if a job is killed for memory, or on a smaller runner.

## Phase 1: Establish the baseline and cheaper comparator

1. In each browser CI job, sample total runner memory and process/container usage during build, service startup, and test execution. Record peak memory, wall time, exit reason, first-attempt test results, and runner image. Keep the report as a small CI artifact; exclude environment values and auth state.
2. Run the current Cypress suite three times on the same runner class. Repeat with Cypress 13's `experimentalMemoryManagement: true`, keeping the same browser, services, specs, and CI configuration. Treat build/startup peaks separately from browser-test peaks.
3. Inventory the tests actually executed, including the effect of `it.only` and skips. Use the same representative assertions in the Playwright pilot so coverage differences do not masquerade as performance gains.

## Phase 2: Playwright pilot

1. Add `@playwright/test`, `playwright.config.ts`, and a `playwright/e2e/` test directory. Add a distinct `test:browser` script; leave the Vitest `test:e2e` script unchanged. Install only Chromium's headless shell and Linux dependencies in CI.
2. Configure one headless Chromium worker in CI, `fullyParallel: false`, zero retries for the comparison, video and tracing off, and screenshots only on failure. Set a global CI timeout. Use a configurable base URL, defaulting to the existing local app address.
3. Start the same MongoDB or FerretDB, Ory, seed, and app commands used by Cypress, with readiness checked before Playwright begins. Select the database backend from the CI job environment; do not start extra browser or service instances.
4. Port representative login/logout, CAPTCHA-backed creation, and event or verification-request create/edit scenarios. Use Playwright locators, `frameLocator` for reCAPTCHA, response waits for meaningful API assertions, and an ignored temporary authenticated storage-state file created from the seeded Ory user. Never upload that file or place the password in reports.
5. Run the pilot three times in each database job with the same memory sampler. Proceed to Phase 3 only if the pilot preserves those assertions, has no OOM or first-attempt reliability regression, and lowers peak test-phase memory by at least 20% against the better Cypress configuration. If it does not, retain Cypress and act on the measured process or startup peak instead.

## Phase 3: Complete and switch the browser suite

1. Port the remaining browser specs and shared login, date-picker, locator, fixture, and network helpers. Remove `it.only`. Keep intentionally skipped scenarios marked and documented; turn the nested test into a normal test or a single serial workflow. Replace cross-test record dependencies with isolated seed data or explicit serial workflows before enabling any parallelism.
2. Run the complete Playwright suite against MongoDB and FerretDB while Cypress remains the required CI check. Compare equivalent active scenarios and recheck peak memory, runtime, and first-attempt results. Repair differences in behavior rather than weakening assertions or increasing global timeouts.
3. Once both Playwright jobs pass three CI runs and retain the measured memory benefit, replace only the two Cypress browser jobs. Keep `cypress-run-component`, Cypress component support/configuration, and the Cypress dependency. Remove browser-only Cypress helpers and the browser jobs' `cypress.env.json` creation; read the existing CI password from the environment in Playwright setup.

## Acceptance and rollback

- All intended active browser scenarios pass on both database backends, including authentication, CAPTCHA, file uploads, network assertions, and create/edit flows. The component job and server-side Vitest E2E project remain green.
- Peak browser-test memory is at least 20% below the better Cypress baseline on the same runner class, with no OOM in three CI runs. The comparison records startup/build peaks separately. Playwright's first-attempt pass rate does not regress.
- If the pilot or complete suite misses the gate, do not remove the Cypress browser jobs. Keep the measurement evidence and apply the lower-cost Cypress or service-memory improvement shown by it.

## Assumptions and references

- The target is the checked-in GitHub Actions workflow and browser E2E only. If the reported pressure is in another, smaller CI environment, repeat the comparison on that actual runner before deciding.
- [Playwright CI guidance](https://playwright.dev/docs/ci) recommends one worker in CI; [worker documentation](https://playwright.dev/docs/test-parallel) explains why parallel workers can increase browser memory. [Browser installation](https://playwright.dev/docs/browsers) documents the Chromium headless-shell option.
- [Cypress experimental features](https://docs.cypress.io/app/references/experiments) documents the Cypress 13 memory option. [GitHub runner specifications](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) document per-job VM resources.

## Tasks

`[x]` done, `[~]` started, `[ ]` not started.

### Phase 1: Baseline

- [x] Memory sampler step in `cypress-run` and `cypress-run-ferretdb` (runner
      total + top processes), uploaded as the `memory-cypress-*` artifact
      without env values or auth state. Script: `.github/scripts/mem-sampler.sh`
      (tested locally; first CI run still has to confirm it survives the step
      and detects the Cypress process)
- [x] Record startup, app-up, and test-phase peaks separately, plus wall time,
      job status, first-attempt results (`cypress/plugins/firstAttempt.ts`),
      and runner image. Build is a separate job, so it is not sampled here
- [ ] Three Cypress runs per database job on the same runner class
- [ ] Three more runs with `experimentalMemoryManagement: true`, nothing else
      changed (set the repo variable `CI_CY_MEMORY_MGMT=true`; the flag is
      wired in `cypress.config.ts`, off by default)
- [x] Inventory the tests that actually execute (`it.only` in `footer.cy.ts`,
      skipped source/header tests, nested `it` in `verificationRequest.cy.ts`).
      Result below

### Phase 2: Pilot

- [ ] Add `@playwright/test`, `playwright.config.ts`, `playwright/e2e/`, and a
      `test:browser` script (leave `test:e2e` alone)
- [ ] CI config: one headless Chromium worker, `fullyParallel: false`, zero
      retries, video/tracing off, screenshots on failure, global timeout,
      configurable base URL
- [ ] Install only Chromium headless shell + Linux deps in CI
- [ ] Reuse the Cypress stack startup (Mongo/FerretDB, Ory, seed, app) with
      readiness checks; backend picked from the job env
- [ ] Gitignored storage-state setup from the seeded Ory user; password read
      from env, never uploaded or logged
- [ ] Port login/logout, CAPTCHA-backed creation (`frameLocator`), and one
      event or verification-request create/edit scenario
- [ ] Three pilot runs per database job with the same sampler
- [ ] Gate decision: same assertions, no OOM or first-attempt regression, and
      ≥ 20% lower test-phase peak than the better Cypress config. If it
      misses, stop here and act on the measured peak instead

### Phase 3: Full port and switch

- [ ] Port the remaining specs and shared helpers (login, date picker,
      locators, fixtures, network waits)
- [ ] Remove `it.only`; keep intended skips marked and documented
- [ ] Turn the nested `it` into a normal test or a serial workflow
- [ ] Replace cross-test record sharing (events, verification requests) with
      isolated seed data or explicit serial workflows
- [ ] Run Playwright beside Cypress on both backends while Cypress stays the
      required check; fix behavior differences without weakening assertions
- [ ] Three green Playwright runs per backend with the memory benefit kept
- [ ] Replace the two Cypress browser jobs only; keep `cypress-run-component`,
      component config, and the Cypress dependency
- [ ] Remove browser-only Cypress helpers and the `cypress.env.json` step
