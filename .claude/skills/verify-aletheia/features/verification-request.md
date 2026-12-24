# Verification request

A fact-checker, reviewer or admin records content that should be fact-checked (a "denúncia"). The request page shows what was reported, its type, impact area, channel, dates and sources; an admin can edit its date and sources. Staff follow requests on a board; everyone else sees a public dashboard. Requests also arrive from the WhatsApp and Instagram chatbots.

## Sub-features

- `vr-required` the form refuses to save without content and publication date.
- `vr-create` saves a request with every field and opens its page, in stage `Pré Triagem`.
- `vr-detail` the page shows each saved field. It is public.
- `vr-edit` an admin adds a source and changes the publication date.
- `vr-list` `/verification-request` shows staff a board (`Pré Triagem`, `Em Triagem`, `Publicado`) and shows visitors and `regular` users the dashboard `Painel de Denúncias`.

## How to get to it (user POV)

- Float button (`testFloatButton`), then `testFloatButtonAddVerificationRequest`, opens `/verification-request/create`. `regular` users do not have this item.
- Header link `Denúncias` (`testVerificationRequestNavLink`) opens the list. It is hidden on narrow viewports.
- A request page: `/verification-request/<data_hash>`. The edit button (`testVerificationRequestEditButton`) shows only to admins.

## Driving it with aletheia verify journey

Preconditions:

- Logged in as `fact-checker` or above: the create page is for staff only. A visitor who opens it is sent to `/login`; a `regular` user is refused (see Gotchas). Editing needs `admin`.

- **Shipped journeys.** `$ALETHEIA verify journey $SKILL/journeys/verification-request.mjs --video` covers every sub-feature as `fact-checker` and `admin` (7 steps). `$SKILL/journeys/roles.mjs` checks that `regular` cannot create one and gets the dashboard.
- **Required fields.** Open the form, click `testSaveButton` at once. `testClaimReviewErrorcontent` and `testClaimReviewErrorpublicationDate` are visible and the URL stays on `/create`.
- **Create.** Fill `field("testClaimReviewcontent")`, the date (`testSelectDate`, then today's `button[role="gridcell"]`), report type (click `testClaimReviewreportType`, then the text `Discurso`), impact area (click `testClaimReviewimpactArea`, then the `li` `Ciência e Tecnologia`), `field("testClaimReviewheardFrom")`, `field("testClaimReviewsource")` with an `https://` URL, `field("testClaimReviewemail")`. Click `testSaveButton`. Wait for a URL that is not `/create`: `/\/verification-request\/(?!create)[\w-]+$/`.
- **Detail.** `testVerificationRequestContent`, `testVerificationRequestReportType`, `testVerificationRequestImpactArea`, `testVerificationRequestSourceChannel` (`Web`), `testVerificationRequestHeardFrom`, `testVerificationRequestPublicationDate` and `testVerificationRequestSource0` show the saved values. A fact-checker sees no `testVerificationRequestEditButton`.
- **Board.** As staff, `/verification-request` shows the new request as `testVerificationRequestCardContent0`.
- **Edit.** As admin, open the request, click `testVerificationRequestEditButton`, `testClaimReviewsource-addSources`, fill `field("testClaimReviewsourceEdit-1")`, pick another date, click `testSaveButton`. `testVerificationRequestSource1` shows the new source, also after a reload.
- **Proof.** `shot()` of the filled form, the detail page, the board, and the detail page after a reload.

## Gotchas

- The content must be unique: the request id is a hash of it, and a second request with the same content fails. Put `uid` in it.
- A `regular` user who opens `/verification-request/create` gets a raw JSON 401 (`special message: only admins!`), not the `/unauthorized` page. This is a known product bug.
- `/verification-request` throws React hydration errors in `yarn dev` for every logged-in user. They show in the runner's digest; they are a known product bug.
- Impact areas are a fixed list and need no internet. Topics, added on the request page, search Wikidata.
- The request page sends `Cache-Control: max-age=60`: after an edit use `page.reload()`, not a new `page.goto()` of the same URL.
- Triage (`Em Triagem`), severity, similar-request suggestions and the board's approve and reject buttons need the AI worker, which this stack does not run. They are not verifiable here.
- The chatbot entry points (WhatsApp, Instagram) need external webhooks and are not verifiable on this stack.
