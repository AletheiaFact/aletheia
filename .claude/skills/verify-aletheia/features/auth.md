# Auth

A visitor logs in from the header user menu with email and password, sees an error for a wrong password, and logs out from the same menu. Logged-in users see their name, email, a profile item and the work items of their role in that menu.

## Sub-features

- `auth-login` logs a seeded user in from the login page.
- `auth-wrong-password` shows `Erro ao fazer login` and keeps the visitor logged out.
- `auth-menu` shows the user's name, email, `testProfileItem` and the role's work items once logged in.
- `auth-logout` ends the session and brings back the login item.
- `auth-signup-page` opens the sign-up form for a new account.

## How to get to it (user POV)

- Header `Minha conta` menu (`testMyAccountItem`), then `Entrar` (`testLoginItem`). It opens `/profile`, which sends a visitor to `/login`.
- Visiting `/login` directly.
- Logged in: header `Minha conta` menu, then `Encerrar Sessão` (`testLogoutItem`).
- Logged out: header `Minha conta` menu, then `Registre-se` (`testRegisterItem`), or `/sign-up`.

## Driving it with aletheia verify journey

Preconditions:

- `$ALETHEIA verify doctor` has no `FAIL`; the seeded users exist (`$ALETHEIA verify users`).

- **Shipped journeys.** `$ALETHEIA verify journey $SKILL/journeys/login.mjs --gif` passes with 4 steps and 4 screenshots. `$SKILL/journeys/roles.mjs` checks the menu and the float button of each role, the sign-up page, and the pages a visitor or `regular` user cannot open (10 steps).
- **Visitor menu.** `page.goto("/")`, click `testMyAccountItem`. `testLoginItem` and `testRegisterItem` are visible.
- **Wrong password.** Click `testLoginItem`, fill `emailFormLogin` and `field("passwordFormLogin")` with a wrong password, click `loginButton`. The `POST /api/.ory/self-service/login` answers 400 and the text `Erro ao fazer login` is visible.
- **Login.** `await login("admin")` (or `fact-checker`, `reviewer`, `regular`). It drives the same form and waits for `/api/.ory/sessions/whoami` to answer 200.
- **Logged-in menu.** Click `testMyAccountItem`. Every user sees their name, email, `testProfileItem` and `testLogoutItem`. Work items by role:
  - `admin`: `testKanbanItem`, `testadminItem`, `testbadgesItem`, `testnamespaceItem`.
  - `fact-checker` and `reviewer`: `testKanbanItem` only.
  - `regular`: none.
- **Logout.** Press `Escape` to close the menu, then `await logout()`. Clicking `testMyAccountItem` again shows `testLoginItem`.
- **Sign-up page.** Click `testRegisterItem`: the URL is `/sign-up` and the heading `Crie uma nova conta` is visible.
- **Proof.** `shot("logged-in-menu", { fullPage: false })` with the menu open shows the user's name and role items.

## Gotchas

- The password field's `data-cy` sits on a wrapper div: fill it with `field("passwordFormLogin")`, not `getByTestId(...).fill()`.
- Logged in, the float button's first render opens a tutorial dialog (`testButtonTutorialOk`) until the browser has the `tutorial_shown` cookie. Every page with the float button can show it (home, personality, claim, kanban, sources, verification requests and more). `login()` closes it on the home page, and the runner closes it again whenever it blocks an action. A journey that verifies the tutorial itself calls `page.removeLocatorHandler(page.getByTestId("testButtonTutorialOk"))` and logs in by hand.
- `/api/.ory/sessions/whoami` answers 401 to every visitor. The runner leaves those out of `network.log`.
- The sign-up submit button is also `data-cy="loginButton"`, and the form refuses to submit without a captcha token.
- No journey creates a new account yet: `auth-signup-page` is only proven to open.
- Not driven by any journey: the `Esqueceu a senha?` link (password recovery through Ory), the TOTP login step (`/login?aal=aal2`), and the profile actions (change password, TOTP setup, delete account).
