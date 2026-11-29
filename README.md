# Claims Module — web client

Angular front end for the DICEUS claims module (FNOL intake, claim lifecycle, reserves with authority
approval, documents, audit log). The API lives in the sibling repository
[diceus_be](https://github.com/MykhailoKrykunenko/diceus_be) (.NET 9), checked out locally as `../diceus`.

|                                            |                                                                                              |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Live front end                             | https://polite-field-0fe47b40f.4.azurestaticapps.net                                         |
| Live API (Swagger)                         | https://diceus-claims-api-akwsgk.azurewebsites.net/swagger                                   |
| Architecture (incl. front end, section 12) | [ARCHITECTURE.md](https://github.com/MykhailoKrykunenko/diceus_be/blob/main/ARCHITECTURE.md) |
| How AI was used                            | [AI-WORKFLOW.md](https://github.com/MykhailoKrykunenko/diceus_be/blob/main/AI-WORKFLOW.md)   |
| Deployment                                 | [DEPLOY.md](DEPLOY.md)                                                                       |

Test users (mock sign-in, no passwords; pick one in the top-right menu): `alice.handler`, `ben.handler` (Handler),
`carol.supervisor` (Supervisor), `david.manager` (Manager). The API is on the Azure Free tier and may take
10–20 seconds to wake up on the first request.

## Stack

- Angular 22 (standalone components, signals, zoneless), Reactive Forms
- Angular Material 3 with a custom palette (`src/styles/_theme-colors.scss`, navy primary / amber tertiary)
- State: services + signals (no NgRx); each screen has a small store (`*.store.ts`)
- i18n: Transloco; every UI text is in `public/i18n/en.json` (enum labels under `enums.*`)
- Tests: Vitest via `ng test`

Requires Node 22.22.3+ or 24.15+ (Angular 22).

## Run

```bash
npm install
# API on http://localhost:5050 (see ../diceus), then:
npm start            # http://localhost:4200, /api is proxied to :5050 (proxy.conf.json)
npm test -- --watch=false
npm run build
```

## Code quality

| Tool                          | What it checks                                                                        | Command                                           |
| ----------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| ESLint + angular-eslint       | TypeScript and templates (recommended + accessibility, OnPush, signals, control flow) | `npm run lint` / `npm run lint:fix`               |
| Stylelint (standard-scss)     | component and global `.scss` files                                                    | `npm run lint:styles` / `npm run lint:styles:fix` |
| Prettier                      | formatting of everything (LF line endings, `.gitattributes`)                          | `npm run format` / `npm run format:check`         |
| All of the above + unit tests |                                                                                       | `npm run check`                                   |

A Husky pre-commit hook runs lint-staged on the staged files: ESLint `--fix`, Stylelint `--fix` and Prettier.

Components keep their template and styles in sibling `.html` / `.scss` files; only tiny components (e.g. the
status chip) keep them inline.

Sign-in is mocked: the app asks `POST /api/auth/token` for a JWT for one of the seeded users
(`alice.handler`, `ben.handler`, `carol.supervisor`, `david.manager`). Switch user/role from the menu in the
top-right corner; the choice is kept in localStorage.

## Structure

```
src/app/
  core/
    api/            typed API layer: models, ApiClient (errors → ApiError + snackbar), ClaimsApi, ReferenceApi
    auth/           AuthService (mock JWT, signals), authInterceptor (Bearer, retry once on 401)
    i18n/           Transloco setup, translated page titles and paginator
    notifications/  snackbar with levels (success / info / warning / error)
  shared/
    domain/         authority thresholds, labels/formatting helpers
    forms/          party form + fields, policy typeahead
    ui/             status chip, confirm dialog, label pipe
  features/         lazy-loaded route sets
    claims-list/    dashboard: filters, paging, empty states
    fnol-intake/    3-step FNOL form (policy & loss → parties & risk objects → reserve & review)
    claim-detail/   header with status transitions; tabs Overview / Parties / Reserves / Documents / Audit Log
```

Every folder under `core/` and `shared/` has an `index.ts` that is its public API, and other folders import it
through the path aliases `@core/*` and `@shared/*` (`import { ClaimsApi } from '@core/api'`). ESLint
(`no-restricted-imports`) rejects deep imports such as `@core/api/claims-api.service` and relative paths into
`core/` or `shared/`. Inside a feature, the `tabs/` and `dialogs/` folders of the claim detail page have their
own `index.ts` as well; a feature is otherwise only reached through its lazy `*.routes.ts`.

Components never call `HttpClient` directly: they go through the feature store or an API service.
HTTP errors are reported once, at the service level (`ApiClient`): 422 validation errors are shown inline in
forms (`notify: 'non-validation'`), everything else as a snackbar.

## Notes on behaviour

- **Authority thresholds** (spec 6.3): ≤ $10,000 auto, ≤ $100,000 Supervisor, above that Manager. The live
  indicator in FNOL and in Add Reserve uses `shared/domain/reserve-authority.ts`; the server decides.
- **Approve / Reject** are shown only to Supervisor and Manager; they are disabled (with the reason) for the
  submitter's own transaction or an amount above the role's authority. **Retract** is shown to the submitter.
- **GL posting** runs in Hangfire; the Reserves tab re-reads reserves every 2.5 s (up to 8 times) while a
  posting is Pending. Failed postings have a retry button.
- **Closing** shows the CC-01…CC-04 checklist; open reserves need an explicit confirmation and a note.
- **Documents** open through a fresh one-hour link (`GET /documents` again) in a new tab.
- FNOL sends an `Idempotency-Key` per intake, so a resend after a network error cannot create a second claim.
