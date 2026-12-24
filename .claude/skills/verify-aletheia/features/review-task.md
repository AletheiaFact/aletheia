# Fact-check review

A sentence goes through the fact-check workflow: a staff user assigns a fact-checker, the fact-checker writes the report and picks a classification, sends it to a reviewer, and the reviewer publishes it on the claim. Each role sees only the actions its stage allows. Until publication the drawer's stepper shows the stage: `Atribuição`, `Rascunho`, `Revisão`, `Publicado`.

## Sub-features

- `review-anonymous` a visitor sees no `Comece uma checagem de fatos` button.
- `review-assign` a staff user assigns a fact-checker; the stage becomes `Rascunho` and the drawer shows `Responsável: <name>`.
- `review-report` the assigned fact-checker fills classification, summary, questions, report, verification and sources, then `Concluir Relatório`.
- `review-send` the fact-checker picks a reviewer and sends to review; the drawer shows `Revisor: <name>` and stage `Revisão`.
- `review-publish` the reviewer (or an admin) publishes; the sentence shows `Afirmação avaliada como: <classification>` to everyone.
- `review-reject` the reviewer sends the report back with a comment (`testClaimReviewADD_REJECTION_COMMENT`).
- `review-cross-check` the fact-checker sends to a cross-checker instead (`testClaimReviewSELECTED_CROSS_CHECKING`).
- `review-methodology` the assignment form offers a methodology (flag `enable_classification_methodology`).

## How to get to it (user POV)

- Claim page, click a sentence (`frase1`), then `Comece uma checagem de fatos` (`testAddFactCheckReviewButton`). Fact-checkers, reviewers and admins see it; a fact-checker can only assign themselves.
- The same drawer, or `Ver página completa` (`testSeeFullReview`, the sentence page `/personality/<slug>/claim/<slug>/sentence/<hash>`), for every later stage.
- `/kanban` (user menu item `testKanbanItem`) shows review tasks by stage.

## Driving it with aletheia verify journey

Preconditions:

- A claim whose content is unique (`createSpeechClaim()` puts the title in it).
- The seeded users `admin`, `fact-checker` (`Verify Checker`) and `reviewer` (`Verify Reviewer`).

- **Shipped journeys.** `$ALETHEIA verify journey $SKILL/journeys/review-publish.mjs --gif` drives every stage, from assignment to the visitor's view of the published review (8 steps). `$SKILL/journeys/review-assign.mjs` stops when the fact-checker sees the report form (7 steps).
- **Assign.** As admin, click `frase1`, then `testAddFactCheckReviewButton`. Fill `field("testClaimReviewusersId")` with `Verify Checker`, click the option with that name, click `testClaimReviewASSIGN_USER`, then `testRecaptchaConfirm`. `testClassificationText` appears and the drawer shows `Responsável: Verify Checker`.
- **Fact-checker view.** Close the drawer (`testCloseReviewDrawer`), `logout()`, `login("fact-checker")`, open the claim, click `frase1`. `testClassificationText`, `testClaimReviewsummary` and `testClaimReviewFINISH_REPORT` are visible.
- **Report.** Click `testClassificationText`, then the option `[data-cy=<classification key>]` (for example `arguable`). Type into `testClaimReviewsummary`, `testClaimReviewquestions0`, `testClaimReviewreport` and `testClaimReviewverification` (see Gotchas). Add a source with `testAddEditorSources`, `field("testClaimReviewSourcesInput")`, `testClaimReviewSourcesButton`. Click `testClaimReviewFINISH_REPORT`, then `testRecaptchaConfirm`. `testClaimReviewSELECTED_REVIEW` appears.
- **Send.** Click `testClaimReviewSELECTED_REVIEW` (no modal), fill `field("testClaimReviewreviewerId")` with `Verify Reviewer`, click the option, click `testClaimReviewSEND_TO_REVIEW`, then `testRecaptchaConfirm`. The drawer shows `Em revisão` and `Revisor: Verify Reviewer`; the fact-checker has no action buttons.
- **Publish.** `login("reviewer")`, open the sentence, click `testClaimReviewPUBLISH`, then `testRecaptchaConfirm`. The action buttons, chips and stepper disappear; the drawer shows the report read-only.
- **Visitor.** `logout()`, open the sentence: `[data-cy=arguable]` (`DISCUTÍVEL`) is visible and `testAddFactCheckReviewButton` is not. `testSeeFullReview` opens the sentence page with the same report.
- **Proof.** A `--gif` of the whole run, a `shot()` per stage with the stepper visible, and the published review seen logged out.

## Gotchas

- Every review action button opens a confirmation modal. Locally the captcha provider is `none`, so it has no widget: click `testRecaptchaConfirm`. Navigation buttons such as `testClaimReviewSELECTED_REVIEW` do not open it. A form with missing fields opens no modal: it shows `Por favor, corrija os seguintes erros` at the top of the form instead.
- `Concluir Relatório` needs a classification, every report section and at least one source.
- The four report fields are sections of one rich-text editor, never inputs. Click the paragraph inside a field (`page.getByTestId(id).locator("p").first().click()`), then `page.keyboard.type()`. A click on the field's centre can leave the cursor in another field: the summary text then lands in `Como verificamos?`.
- The report editor loads after the action buttons. Wait for `testClaimReviewsummary` before typing or taking a screenshot.
- The reviewer picker lists only reviewers and admins. The error `testReviewerError` ("O revisor não pode ser um usuário atribuído a essa checagem.") shows when the chosen reviewer is one of the assigned users, so it needs an admin or reviewer assigned as fact-checker. No journey drives it.
- No journey drives rejection or cross-checking yet.
- `enable_classification_methodology` is off locally (no Unleash), so `review-methodology` is not verifiable on this stack. Cypress stubs `/api/reviewtask-methodology`; a verification must not.
- Who may publish is also checked on the server; the `verify-review-publish` skill covers that exhaustively.
