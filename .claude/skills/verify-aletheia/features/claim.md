# Claim

A fact-checker, reviewer or admin records something a personality said (a speech claim) or showed (an image claim). Aletheia splits a speech into sentences; each sentence opens a drawer where staff can start a fact-check.

## Sub-features

- `claim-speech` creates a speech claim with title, content, date, source and the terms checkbox.
- `claim-sentences` splits the content into sentences `frase1`, `frase2`, and so on.
- `claim-drawer` opens a sentence drawer with `Ver página completa` and, for staff (fact-checker, reviewer, admin), `Comece uma checagem de fatos`.
- `claim-image` creates an image claim from an uploaded PNG or JPEG, with or without a personality.

## How to get to it (user POV)

- Float button (`testFloatButton`), then `testFloatButtonAddClaim`. It opens `/claim/create`, with `?personality=<slug>` when started from a personality page. `regular` users do not have this item.
- The type picker offers `Discurso` (`testSelectTypeSpeech`), `Imagem` (`testSelectTypeImage`), `testSelectTypeDebate` and `testSelectTypeUnattributed` (general information, no personality). CSS shows the labels in capitals; the text is not.
- A speech claim's page: `/personality/<personality-slug>/claim/<claim-slug>`. An image claim without a personality: `/claim/<claim-slug>`.
- `/claim` opens on the fact-checks tab; claims are on the `testRepositoryClaimsTab` tab (`/claim?tab=claims`). See [repository](./repository.md).

## Driving it with aletheia verify journey

Preconditions:

- Logged in as `fact-checker` or above. A speech claim needs the personality (`addPersonality()` from `journeys/lib/claim.mjs`).

- **Shipped journeys.** `$ALETHEIA verify journey $SKILL/journeys/personality-claim.mjs --video` creates a speech claim and passes with 5 steps. `$SKILL/journeys/repository.mjs` also creates an image claim.
- **Shared helpers.** `createSpeechClaim(ctx, title)` and `createImageClaim(ctx, title, uid)` from `journeys/lib/claim.mjs` run each path and return the claim path.
- **Open the form.** Click `testFloatButton`, `testFloatButtonAddClaim`, `testSelectTypeSpeech`, then `testSelectPersonality` (the page's personality is already chosen).
- **Fill.** `field("testTitleClaimForm")`, `field("testContentClaim")`, the date (`testSelectDate`, then the `button[role="gridcell"]` with today's day), `field("testSource1")`, then click `testCheckboxAcceptTerms`.
- **Save.** Click `testSaveButton` (`Publicar afirmação`). The URL becomes `/personality/oprah-winfrey/claim/<slug>` and the heading is the title.
- **Image.** From any page: `testFloatButton`, `testFloatButtonAddClaim`, `testSelectTypeImage`, `testContinueWithoutPersonality`. Fill title, date and source, `page.setInputFiles('input[type="file"]', { name, mimeType: "image/png", buffer })`, click `testCheckboxAcceptTerms`, then `testSaveButton` (`Publicar imagem`). The URL becomes `/claim/<slug>` and the page title is the claim title.
- **Sentence drawer.** Click `frase1`. `testSeeFullReview` and `testAddFactCheckReviewButton` are visible.
- **Proof.** `shot("claim-page")`, then `page.reload()` and the heading is still there.

## Gotchas

- The claim slug is the title lowercased, with accents and punctuation removed and spaces as `-`. A second claim with the same title in the namespace fails with 409. The helpers build the expected URL from a plain title such as `` `Claim ${uid}` ``: keep titles to letters, digits and spaces.
- Two claims with exactly the same content share their sentences' fact-check state, because a sentence's id comes from the whole content and its position. Put `uid` in the content (the helpers put the title in it), or a new claim shows an old assignment.
- Form fields are MUI TextFields with `data-cy` on the wrapper: use `field(id)`.
- The sentence drawer is `position: fixed`: shoot it with `{ fullPage: false }`. It also covers the header and hides the float button; close it (`testCloseReviewDrawer`) before using the user menu.
- Image claims upload to LocalStack S3 (PNG or JPEG, up to 10 MB). An image whose bytes were uploaded before sends the user to the old claim instead of creating one, so never reuse a fixed file such as `cypress/fixtures/imageTest2.png`: `createImageClaim()` builds a new PNG from `uid`.
- Not driven by any journey: debate claims, `Informação geral` claims, and an admin hiding or deleting a claim.
