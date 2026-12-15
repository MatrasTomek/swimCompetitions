# Admin-only removal of start lists (SC-054)

## Goal
Only the admin may remove start lists.

## State before the change
- Server: `DELETE /api/v1/competitions/{slug}` and `DELETE /api/v1/announcements/{id}` already call
  `api_require_admin()` (club user token → 403, no token → 401). The admin removes lists in `/admin/zawody`.
- SPA: the home page showed "Usuń" to everyone next to the legacy lists stored in the browser's
  `localStorage` ("Moje wcześniejsze listy"). That was the only removal a non-admin could perform.

## Change
- `public/home/home.component.ts`: "Usuń" for legacy local lists is rendered only when `auth.isAdmin()`;
  `removeLocal()` returns early for non-admins (defence in depth if the method is ever wired elsewhere).
  The "results kept on the account" note was dropped from the confirmation, since it applied only to club users.
- Non-admin visitors keep read access to their legacy local lists; they can no longer remove them from the UI
  (clearing site data in the browser still removes them — it is their own browser storage).
- This replaces "(they can still be removed)" from `docs/2026-12-15-admin-shared-startlists.md` (SC-053) for non-admins.

## Start list page: no "PDF wyniki" button
- `public/start-list/start-list.component.ts`: the "⬇ PDF wyniki" link (to `GET /competitions/{slug}/pdf`) is no longer
  shown on start lists; the `pdfUrl` getter went with it. The results PDF stays on the results page
  (`/zawody/<slug>/wyniki`, "⬇ Pobierz PDF"), and the API endpoint is unchanged.
