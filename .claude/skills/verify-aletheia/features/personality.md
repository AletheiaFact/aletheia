# Personality

A logged-in user adds a public figure to Aletheia by searching Wikidata and choosing a result. The personality page then shows their name, description, picture and Wikipedia link from Wikidata, plus counts of their claims and reviews.

## Sub-features

- `personality-search` lists Wikidata matches for a typed name, in two groups: already on the site, and available to add.
- `personality-add` creates the personality from a chosen result (`Inserir`) and opens their page.
- `personality-page` shows the Wikidata data and the counts.
- `personality-existing` a person already added shows `Veja o perfil` instead, which opens their existing page.

## How to get to it (user POV)

- Float button (`testFloatButton`, bottom right), then `testFloatButtonAddPersonality`, opens `/personality/search`.
- `/personality`, button `Incluir personalidade` (`testButtonCreatePersonality`), also shown to visitors.
- A visitor who opens `/personality/search` is sent to `/login`.

## Driving it with aletheia verify journey

Preconditions:

- Logged in, any role: visitors have no float button, and `regular` users see only `testFloatButtonAddPersonality` in it. The journeys use `login("admin")`. The server reaches Wikidata over the internet.

- **Shipped journeys.** `$ALETHEIA verify journey $SKILL/journeys/personality-claim.mjs --video`: steps 1 and 2 add the person. `$SKILL/journeys/repository.mjs` adds them, searches again, and opens the existing page through `Veja o perfil`.
- **Shared helper.** `addPersonality({ page, expect, field })` from `journeys/lib/claim.mjs` runs the whole path for `Oprah Winfrey`, for a new or an existing personality.
- **Search.** On `/personality/search`, `field("testInputSearchPersonality").fill("Oprah Winfrey")`. Within 60 s a button whose `data-cy` is the name (`getByTestId("Oprah Winfrey")`) appears. It reads `Inserir` under `Personalidades disponíveis para adição`, or `Veja o perfil` under `Personalidades no site` once the person was added.
- **Add.** Click that button. The URL becomes `/personality/oprah-winfrey` and the heading `Oprah Winfrey` is visible with the Wikidata description and picture.
- **Existing.** Search the same name again: the button reads `Veja o perfil`, and clicking it opens the same URL.
- **Proof.** `shot("personality-page")`, then open `/personality` and see the new card: a second view of the stored personality.

## Gotchas

- The search calls the real Wikidata API from the server. Without internet there are no results: report the check as not verifiable, do not stub it.
- Cypress uses a Wikidata mock on port 4590 (`cypress/plugins/wikimediaMock.ts`); the verify stack does not. Data from Wikidata can change over time.
- The slug is the Wikidata label in the UI language, lowercased, with accents and punctuation removed (`oprah-winfrey`), not what was typed.
- Name, picture, description and Wikipedia link come from Wikidata on each read, cached for 7 days. The search itself is never cached. A missing picture is not by itself a bug.
- The counts have no `data-cy`: read the text `N discursos adicionados` and `N avaliações de sentenças`.
- Not driven by any journey: an admin hiding, unhiding or deleting a personality from the page toolbar (a hidden personality answers 404 to everyone else), and the history page `/personality/<slug>/history`.
