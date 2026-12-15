# SC-053 — Admin-only start list import, lists visible to everyone

Date: 2026-12-15 · Branch: `SC-053-admin-shared-startlists`
Spec: `docs/superpowers/specs/2026-12-15-admin-shared-startlists-design.md` ·
Plan: `docs/superpowers/plans/2026-12-15-admin-shared-startlists.md`

## What changed

Before this change, every visitor could import a club's start list at `/import`. The list was kept only in that
visitor's browser (`localStorage`, `/moje/:id/lista`). Now **only the admin** imports. Each import is saved to
`zawody/` on the server, and everyone sees it on the home page and at `/zawody/<slug>/lista`.

- **Backend**
  - `POST /startlist/preview` calls `api_require_admin()` before the per-IP rate limit. Anonymous calls get 401,
    club users get 403, and neither uses a rate-limit slot. The endpoint still only parses and writes nothing.
  - The SPA saves the parsed list through the existing admin-only `POST /competitions` (JSON body with `bloki`).
    That endpoint now also keeps `contest_url`, but only when the new
    `normalize_contest_page_url()` (`includes/startlist_parse.php`) accepts it. It must be a
    `livetiming.pl/contest/{uuid}` page (`sl_contest_uuid()` + `is_allowed_contest_host()`), and it is stored as
    `https://livetiming.pl/contest/{uuid}`. Any other value (a foreign host, `javascript:`, a PDF link, a
    non-string) is dropped and the file is still saved.
- **Frontend**
  - `/import` is behind `adminGuard`. "Pobierz zawody" appears in the admin header and, on public pages, only for
    the admin. The import links on the home page are admin-only too.
  - After a successful preview, the import calls `createCompetition()` and goes to `/zawody/<slug>/lista`. A failed
    save (HTTP error, or a 200 `{error}`) shows the server's message and stays on `/import`.
  - A list whose PDF header has no name is saved as `Lista startowa – <klub>` (`public/import/list-name.ts`,
    unit-tested).
  - "Pobierz wyniki na konto" now also appears on server lists that carry `contest_url`.
  - Old browser lists stay readable under "Moje wcześniejsze listy (tylko w tej przeglądarce)" and at
    `/moje/:id/lista` (they can still be removed). `LocalCompetitionsService.add()` was removed, so nothing new is
    written to `localStorage`.

## Decisions

- **Save into `zawody/` (spec approach A).** These files already work with the home page, the start list view,
  results PDF, `/admin/zawody` and live result fetching. A new MongoDB collection would make public pages depend on
  MongoDB, and a separate directory would only duplicate `zawody/`. Both were rejected.
- **Two calls (preview, then `POST /competitions`) instead of a new combined endpoint.** This reuses the admin-only
  create path and its `unique_filename()`. Re-importing the same contest therefore creates a second file
  (`<slug>_2.json`), and the admin deletes the extra one in `/admin/zawody`, as before.
- **The auth check runs before the rate limit**, so unauthenticated traffic cannot use up the limiter's slots.
- **`contest_url` is normalised on the server**, not trusted from the SPA. The results fetch validates it again on
  the server.
- **Fallback name `Lista startowa – <klub>`.** Before this change, a PDF without a header name could still be
  imported, because the list lived only in the browser. `POST /competitions` requires `nazwa`, so without a
  fallback those imports would now fail. A generic name keeps the form working as before, and the admin can rename
  the list in `/admin/zawody`.
- **On server lists, the results button appears only when `contest_url` exists.** Club users cannot import, so a
  disabled button with a "re-import" hint would mean nothing to them. Old local lists without `contest_url` keep
  the disabled button, with a note that results cannot be fetched for them. Old local lists that do have
  `contest_url` keep a working button (`public/start-list/start-list.component.ts`).

## What the reviews caught

- **Task 1 review:** clean. One minor point was deferred: `competitions.php` always loads `startlist_parse.php`,
  which could be lazy-loaded.
- **Task 2 review (Important, fixed in `ad4e14c`):**
  - The save's `!ok` branch hid the server's validation error (`POST /competitions` answers validation errors as
    HTTP 200 `{error}`). The SPA now shows `res.error`, and the `createCompetition()` response type has
    `error?: string`.
  - An empty `nazwa` from a PDF header now blocked the import. This is fixed with the fallback name above.
- **Accepted / deferred minors:**
  - When the admin's token expires during an import, the 401 makes the existing error interceptor log out and
    redirect to `/logowanie`, so the error message is lost (Review Focus 1). In practice the preview, which is
    admin-only too, fails first, before any list is parsed. Text fields survive in `sessionStorage`, but the chosen
    file does not.
  - A competition JSON uploaded by the admin (multipart branch of `POST /competitions`) is saved as-is, so its
    `contest_url` is not normalised. This is admin-only, and the results fetch checks the URL again on the server.
  - `/import` shows the public header to the admin, so the admin nav link is never marked active there.
  - Pre-existing issues: the admin competition form ignores a 200 `{error}`, and `competitions.php` saves
    `nazwa` untrimmed in the multipart branch.
- **Found during final verification (Task 3), fixed in the same task:**
  - The cookie banner (`shared/cookie-banner/cookie-banner.component.ts`) still said that athlete data from
    imported start lists was kept only in the browser and never saved on the server. It now lists what the browser
    really stores (login session — the JWT is in `localStorage` — view settings, form state, lists imported earlier
    in this browser) and says that published start lists are visible to every visitor and come from livetiming.pl,
    where they are public. Visitors who already clicked "Rozumiem" do not see the banner again (`CONSENT_KEY`
    unchanged).
  - On an old local list, the notes said "imported by you" and, for a club user without `contest_url`, asked them
    to re-import, which only the admin can do now. They now say the list was imported earlier in this browser and
    that results cannot be fetched for it, pointing to the home page.
  - The club-user hints on `/konto/zawodnicy` and both statistics pages linked to "zaimportowanej listy startowej"
    (implying the user imports); they now say "listy startowej zawodów".
- **Final whole-branch review, fixed in one wave:**
  - `/import` now renders `<app-header [isAdmin]="true" />` (the route is behind `adminGuard`), so the admin keeps
    the admin nav there (logout, "Pobierz zawody" highlighted). This resolves the deferred header minor above.
  - The `bloki` branch of `POST /competitions` stored raw body values. It now stores the trimmed, length-capped
    `nazwa`, `miejsce`, `data` and `klub`; `basen` is kept only as `25m` or `50m` (any other value drops the key,
    and readers default to `50m`, as for older files without it).
  - `startlist_parse.php` (and with it the PDF extractor) is loaded only in that branch, not on every
    competitions request. This resolves the Task 1 minor above.
  - `CLAUDE.md` documents the optional `contest_url` in `zawody/*.json`; the "Decisions" note on local lists now
    says the disabled button applies only to lists without `contest_url`.

## Verification

- PHP CLI suite in the dev container: all 11 scripts ALL OK, including `test_contest_http_get.php`, the three
  MongoDB tests, and `test_startlist_link.php` with 11 new `normalize_contest_page_url()` checks. `php -l` is clean
  on the changed files.
- curl (Task 1): preview without a token → 401, with a club-user token → 403. `POST /competitions` with a foreign,
  `javascript:` or non-string `contest_url` → saved without it.
- Browser (Task 2): visitor and club user see no import link, and `/import` redirects. An admin import from a real
  PDF link lands on the server list (115 rows). A mocked failing save shows the error. A club user sees the results
  button on a list with `contest_url`.
- Review Focus 5 (Task 3): two identical `POST /competitions` calls → `rf5_test_zawody.json` and
  `rf5_test_zawody_2.json`, both returned by `GET /competitions`, both on the home page for an anonymous visitor
  (no import links). The admin deleted one in `/admin/zawody` (confirm dialog), and the other was deleted through
  the API.
- `npm test` and `npm run build` in `swim-frontend/` pass.
