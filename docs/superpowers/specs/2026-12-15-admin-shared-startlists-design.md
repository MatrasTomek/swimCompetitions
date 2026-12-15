# Admin-only start list import, lists visible to everyone — design

Date: 2026-12-15 · Size: small change

## Intent

Today every visitor imports a club's start list at `/import` and keeps it only in their own browser
(`localStorage`, `/moje/:id/lista`). The owner wants it simple: **one admin** imports start lists exactly
the way the import works now, and **everyone who opens the site sees them**.

## Goals

- `/import` is available only to the logged-in admin; visitors and club users no longer import.
- An imported list is saved on the server and shown to everyone on the home page and at `/zawody/:slug/lista`.
- The import form itself (contest search, PDF upload, PDF link, club, pool length) works exactly as today.

## Non-goals

- No imports by club accounts, no per-club ownership, no approval workflow.
- No migration of lists people already hold in their browsers.

## Anti-goals

- A visitor must never be able to write a competition file on the server.
- The import must not change how existing admin lists, result fetching or PDFs behave.

## Approaches

- **A. Save into `zawody/` like the admin's existing lists (chosen).** Home page, start list view, results
  PDF, admin competition list and live result fetching already work on these files.
- B. New MongoDB collection — a second parallel path and a dependency on MongoDB for public pages. Rejected.
- C. Separate directory — duplicates A for no gain. Rejected.

## Design

- **Backend:** `POST /startlist/preview` and the upload/link variants require `api_require_admin()`
  (401/403 otherwise). After parsing, the admin saves through the existing `POST /competitions` with `bloki`
  (already admin-only), extended to keep `contest_url` when given. Re-importing is allowed and creates a new
  file (admin deletes the old one in `/admin/zawody`, as today).
- **Frontend:** `/import` behind `adminGuard` (anonymous → `/logowanie`); the "Import" link is shown only
  to the admin. On success the import saves to the server and navigates to `/zawody/:slug/lista`.
- **Results for club accounts:** "Pobierz wyniki na konto" is shown on a server list when it has
  `contest_url` (today it is only on local lists).
- **Old browser lists:** the "Moje listy (tylko w tej przeglądarce)" section and `/moje/:id/lista` stay,
  read-only, so lists people already have do not vanish; nothing new is written there.
- Docs (`CLAUDE.md`, `docs/`) updated: the preview is no longer public.

## Left to the builder

- Whether preview + save become one endpoint or stay two calls (two calls reuse existing code; prefer that).
- Exact wording of the "log in" redirect / messages.
