# Design notes

- **Same-origin API proxy.** The browser only calls `/api/*`; `next.config.js` rewrites it to FastAPI. The auth cookie therefore belongs to the frontend domain, and CORS is unnecessary.
- **JWT in an httpOnly cookie.** Not readable from JavaScript, so XSS can't steal the token. The session lasts 60 minutes. The frontend learns who is signed in by calling `/auth/me`.
- **Mocked auth.** One seeded user. IAM, accounts and billing are out of scope, as the brief allows.
- **SQLite + SQLAlchemy.** Zero setup and enough for this scope. The ORM keeps queries portable if the database changes to Postgres.
- **Derived `record_count`.** Computed in SQL on every read, so it can't go stale after record changes.
- **Validation in two places.** The form validates per record type for instant feedback. The API validates again, since it is the real boundary (`records.py`).
- **Server-side search, filter and pagination.** The server limits and counts results, so table size doesn't affect page weight.
- **Self-seeding.** On startup, if the `users` table is empty, the app creates the admin user and sample data. A fresh deploy works without a manual step.
- **UI.** Tailwind with shared classes in `globals.css` (buttons, panels, tables, modals), styled after the Route 53 console. `FormModal` handles every dialog, and `Shell` is the console frame. Colours that change in dark mode are CSS variables, so dark mode is one class on `<html>`.
- **BIND import/export.** `bind.py` parses zone files (`$ORIGIN`, `$TTL`, relative names, multi-line SOA, quoted TXT) and writes them back. Imported rows go through the same validation as the API; anything unsupported or invalid is returned in `skipped` instead of failing the whole import.
- **Record values.** One text column, one value per line, validated per line. This is how Route 53 shows MX/SRV (`10 mail.example.com`) and allows multi-value records, so no extra priority/weight/port columns are needed.
- **Alias records.** An `alias` flag plus `evaluate_health`; the target DNS name is stored in `value`. The target pickers in the form are UI only.
- **Default records.** `new_zone()` adds the NS and SOA records every Route 53 zone has; they can't be deleted.
- **Record names.** The API normalises names (`@`, `www` or a full name), so the form's fixed `.zone` suffix and the stored data can't disagree.
- **Bulk delete.** One request deletes all selected records.
- **Placeholders.** Every sidebar item except Hosted zones (Dashboard, Traffic Policies, Health Checks, Resolver, Profiles and the rest) shares one `[section]` "Coming soon" route generated from `lib/nav.ts`.

## Trade-offs and next steps

- No refresh tokens or password change flow.
- Zone names aren't checked for uniqueness.
- SQLite limits the backend to one instance; a larger deployment would use Postgres.
- Possible additions: routing policies, working DNSSEC and tags tabs, zone tags, merging imported records with the same name and type.
