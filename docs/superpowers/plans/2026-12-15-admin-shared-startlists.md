# Admin-only start list import, shared lists — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only the admin imports start lists (form unchanged); each import is saved to `zawody/` and visible to everyone.

**Architecture:** `POST /startlist/preview` becomes admin-only. The SPA, after a successful preview, saves the
competition through the existing admin-only `POST /competitions` (JSON body with `bloki`), which now also keeps a
validated `contest_url`. `/import` is behind `adminGuard`; the start list page offers "Pobierz wyniki na konto"
on server lists that carry `contest_url`.

**Tech Stack:** PHP 8.3 (no framework, CLI assertion scripts), Angular 22 standalone + signals, PrimeNG, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-15-admin-shared-startlists-design.md`

## Global Constraints

- Branch `SC-053-admin-shared-startlists`; commits one line, prefix `[SC-053]`, ending with the Co-Authored-By line.
- A visitor or club user must never write a file in `zawody/` and must get 401/403 from `POST /startlist/preview`.
- Import form (search, PDF upload, PDF link, club, pool length, drawing-club easter egg) behaves exactly as today.
- Existing local lists (`/moje/:id/lista`, "Moje listy" section) stay readable; nothing new is written to `localStorage`.
- `contest_url` stored only when it is a `livetiming.pl/contest/{uuid}` page (`sl_contest_uuid()` + `is_allowed_contest_host()`), normalised to `https://livetiming.pl/contest/{uuid}`.

## Review Focus

1. Admin token expired while on `/import` → save returns 401 → interceptor logs out; the parsed list must not be silently lost without a message (error shown).
2. `contest_url` with a foreign host / `javascript:` / non-string in `POST /competitions` → dropped, file still saved. (Test in Task 1.)
3. Preview succeeds but save fails (500, disk) → error message, no navigation. (Task 2 manual check.)
4. Club user opens `/import` directly → redirected to `/logowanie`; "Pobierz zawody" links hidden for visitors and club users. (Task 2 browser check.)
5. Two imports of the same contest+club → two files with unique names (`unique_filename()`), both listed; admin deletes one in `/admin/zawody`. (Task 3 browser check.)

---

### Task 1: Backend — admin-only preview, `contest_url` kept on save

**Files:**
- Modify: `api/v1/startlist.php` (require admin; header comment)
- Modify: `api/v1/competitions.php` (POST with `bloki` keeps `contest_url`)
- Modify: `includes/startlist_parse.php` (add `normalize_contest_page_url()`)
- Test: `scripts/tests/test_startlist_link.php` (extend)

**Interfaces:**
- Produces: `normalize_contest_page_url(mixed $url): ?string` — `https://livetiming.pl/contest/{uuid}` or `null`.
- Produces: `POST /competitions` body `{nazwa, miejsce, data, klub, basen, bloki, contest_url?}` → `{ok: true, file: "<slug>.json"}`; saved JSON has `contest_url` only when valid.

- [ ] **Step 1: Failing tests** in `test_startlist_link.php`:
  `normalize_contest_page_url('https://livetiming.pl/contest/<uuid>')` → same URL; `'https://www.livetiming.pl/contest/<uuid>?x=1'` → `https://livetiming.pl/contest/<uuid>`; `'https://evil.pl/contest/<uuid>'`, `'javascript:alert(1)'`, `'https://live.livetiming.pl/zak/startowa.pdf'`, `123`, `null` → `null`.
- [ ] **Step 2: Run** `php scripts/tests/test_startlist_link.php` — expect FAIL (undefined function).
- [ ] **Step 3: Implement** `normalize_contest_page_url()` with `sl_contest_uuid()` + `is_allowed_contest_host()` (require `functions.php` if not loaded).
- [ ] **Step 4: Run** the test — PASS; run the full PHP CLI suite from CLAUDE.md — all PASS.
- [ ] **Step 5:** `handle_startlist()` calls `api_require_admin()` (require `require_auth.php`) before the rate limit; update the file comment ("admin only; the SPA saves via POST /competitions"). In `competitions.php` POST-with-`bloki` branch, add `contest_url` from `normalize_contest_page_url($body['contest_url'] ?? null)` when non-null. `php -l` both files.
- [ ] **Step 6: Verify in dev container** (temporary gitignored dev `includes/secrets.php`): `curl -X POST /api/v1/startlist/preview` without token → 401; with a `role:user` JWT → 403; with admin token → normal parse response.
- [ ] **Step 7: Commit** `[SC-053] feat: start list import is admin-only and keeps the contest page`

### Task 2: Frontend — admin-only import that saves to the server

**Files:**
- Modify: `swim-frontend/src/app/app.routes.ts` (`canActivate: [adminGuard]` on `import`)
- Modify: `swim-frontend/src/app/core/models/index.ts` (`Competition.contest_url?: string`)
- Modify: `swim-frontend/src/app/public/import/import.component.ts` (save via `api.createCompetition`, navigate to `/zawody/<slug>/lista`, drop `LocalCompetitionsService` use)
- Modify: `swim-frontend/src/app/shared/header/header.component.ts` ("Pobierz zawody" only when `auth.isAdmin()`; also in the admin nav)
- Modify: `swim-frontend/src/app/public/home/home.component.ts` (both import links only for admin; "Moje listy" title → "Moje wcześniejsze listy (tylko w tej przeglądarce)")
- Modify: `swim-frontend/src/app/public/start-list/start-list.component.ts` (`contestUrl` from `competition().contest_url` for local and server lists)
- Modify: `swim-frontend/src/app/core/services/local-competitions.service.ts` (remove `add()`; doc: legacy read/remove only)

**Interfaces:**
- Consumes: Task 1 `POST /competitions` contract; `ApiService.createCompetition(data: Partial<Competition>)` → `{ok, file?}`.

- [ ] **Step 1:** Implement the changes above. In `doImport()` after `res.ok`: `createCompetition({...withContestFallbacks(res.zawody), ...(contestUrl ? {contest_url: contestUrl} : {})})`; on `{ok, file}` → `router.navigate(['/zawody', file.replace(/\.json$/, ''), 'lista'])`; on error/`!ok` → `fail(err.error?.error ?? 'Nie udało się zapisać listy.')`. Keep `loading` true across both calls.
- [ ] **Step 2: Run** `npm test` and `npm run build` in `swim-frontend/` — PASS, no new warnings.
- [ ] **Step 3: Browser check** (dev backend + `npm start` pointing at local API): visitor and club user don't see "Pobierz zawody" and `/import` redirects to `/logowanie`; admin imports a PDF → lands on `/zawody/<slug>/lista`; in a private window the list is on the home page; old local list still opens.
- [ ] **Step 4: Commit** `[SC-053] feat: admin imports start lists to the server, everyone sees them`

### Task 3: Docs + final verification

**Files:**
- Modify: `CLAUDE.md` (startlist route row: admin-only, saved via `/competitions`; frontend import/local-list bullets; Security Patterns preview line)
- Create: `docs/2026-12-15-admin-shared-startlists.md` (process, decisions, review findings — English)

- [ ] **Step 1:** Update docs.
- [ ] **Step 2:** Full PHP CLI suite, `npm test`, `npm run build` — all PASS. Review Focus 5 in browser.
- [ ] **Step 3:** Independent review of the branch; fix; re-review.
- [ ] **Step 4: Commit** `[SC-053] docs: admin-only start list import`
