# Repository

`/claim` is the repository: anyone can browse the published fact-checks and the registered claims, search them, and narrow them with filters. The filters live in the URL, so a reload or a shared link keeps them.

## Sub-features

- `repository-tabs` `/claim` opens on the fact-checks tab (`Checagens`); the claims tab (`Afirmações`) is `/claim?tab=claims`.
- `repository-search` a search with no result shows an empty state with a button that clears it.
- `repository-filters` claims filter by personality, declaration date (7 days, 30 days, year, or a period), content type and whether they have reviews; fact-checks filter by classification, personality, date, content type and topic. Each active filter shows a chip.
- `repository-methodology` the fact-checks tab lists classifications in the `Aletheia` or `RNCD Debate` wording.

## How to get to it (user POV)

- Header `Repositório` menu, or `/claim`.
- Tabs `testRepositoryReviewsTab` and `testRepositoryClaimsTab`.
- On a phone viewport the filters move into a sheet opened by `testRepositoryOpenFilters`.

## Driving it with aletheia verify journey

Preconditions:

- `$ALETHEIA verify doctor` has no `FAIL`. Visitors can use it; the journey logs in as `admin` only to create claims.
- An empty database shows empty tabs. Create claims first; the fact-checks tab needs a published review (see [review-task](./review-task.md)).

- **Shipped journey.** Run `$ALETHEIA verify journey $SKILL/journeys/repository.mjs --video`. It creates a speech and an image claim, then drives the tabs, the `Imagem` filter, a reload and the empty search (8 steps).
- **Tabs.** `page.goto("/claim")`: `testRepositoryReviewsTab` has `aria-selected="true"`. Click `testRepositoryClaimsTab`: the URL gets `tab=claims` and `testRepositoryResults` lists the claims.
- **Filter.** `page.locator("[data-cy=testRepositoryContentModel-Image] input").check()`. The URL gets `contentModel=Image`, the chip `testRepositoryActiveFilter-contentModel-Image` shows, and only image claims stay. After `page.reload()` the box is still checked.
- **Clear.** `testRepositoryClearFilters` brings the URL back to `?tab=claims`. A chip's delete icon clears only that filter.
- **Empty search.** Fill `[data-cy=testRepositorySearch] input` with text nothing matches: `testRepositoryEmpty` shows; `testRepositoryEmptyClear` empties the search.
- **Proof.** `shot()` after each filter change, with the chip and the result count (`testRepositoryTotal`) in view.

## Gotchas

- The list requests send `Cache-Control: max-age=60`: a repeated URL within a minute can come from the browser cache. Prove a change from the screen, not from a new request.
- Other handles: `testRepositoryReviewStatus-with` / `-without`, `testRepositoryDatePreset-7d` / `-30d` / `-year`, `testRepositoryMethodology-aletheia` / `-rncd-debate`, `testRepositoryClassification-<key>`, `testRepositorySort`, `testRepositoryLoadMore`.
- Not driven by any journey: the fact-checks tab with data, the classification and methodology filters, the date filters and the phone sheet. `cypress/e2e/tests/repository.cy.ts` covers them with a stubbed review list.
