# AWS Route 53 Clone

A Route 53 console clone: manage hosted zones and DNS records (A, AAAA, CNAME, TXT, MX, NS, PTR, SRV, CAA).
Records are stored only; no real DNS is served.

**Stack:** Next.js 14 (TypeScript, Tailwind) · FastAPI · SQLite (SQLAlchemy)

**Features:** mocked login/logout with persistent session · hosted zone and DNS record CRUD (multi-value, alias and default NS/SOA records), search, sort, filter, pagination · Route 53 console look (top bar, grouped navigation, tables, modals, notifications) · placeholder pages for the other sections.
**Bonus:** BIND import · JSON/BIND export · bulk record delete · dark mode · keyboard shortcuts.

## Run locally

```bash
# backend  → http://localhost:8000  (docs at /docs)
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload

# frontend → http://localhost:3000
cd frontend
npm install
npm run dev
```

Log in with **admin / admin123** (the account ID field is cosmetic; any value works). Signing out, or an expired session, returns you to the login page with a message. Press `?` in the app for keyboard shortcuts (`/` filter, `c` create, `r` refresh, `t` dark mode, `Alt+S` search pages). The first start creates the database and seeds the admin user plus three sample zones.

Tests: `cd backend && pip install pytest httpx && pytest`

## Configuration

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `API_URL` | frontend (build time) | `http://localhost:8000` | Backend the `/api/*` proxy points to |
| `SECRET_KEY` | backend | dev value | JWT signing key, **set in production** |
| `DATABASE_URL` | backend | `sqlite:///./data/app.db` | Point at a persistent volume when deploying |
| `COOKIE_SECURE` | backend | off | Set to `1` behind HTTPS |

## Deploy

Backend (Railway/Render): run `uvicorn app.main:app --host 0.0.0.0 --port $PORT` and mount a volume for `backend/data`.
Frontend (Vercel): root `frontend/`, set `API_URL` to the backend URL.
No manual seeding needed; the app seeds itself when the database is empty.

## Layout

```
backend/app/   main.py · auth.py · zones.py · records.py · bind.py · models.py · schemas.py · seed.py · database.py
frontend/src/  app/ (pages) · lib/nav.ts · components/ (Shell, ui) · context/AuthContext.tsx · lib/api.ts
```

## Database

| Table | Columns |
|---|---|
| `users` | id, username (unique), password_hash, created_at |
| `hosted_zones` | id (uuid), name, type (Public/Private), comment, created_at, updated_at |
| `dns_records` | id (uuid), hosted_zone_id → hosted_zones (cascade), name, type, value, ttl, alias, evaluate_health, created_at, updated_at |

`value` holds one value per line; MX and SRV values include their numbers (`10 mail.example.com`), as in Route 53. For alias records `value` is the target DNS name.

`record_count` on a zone is computed with a subquery, not stored.

## API

All routes except login need the session cookie. Lists return `{ data, total, page, page_size }`.

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login`, `/auth/logout` | Sets / clears the httpOnly JWT cookie |
| GET | `/auth/me` | Current user, 401 if not signed in |
| GET, POST | `/hosted-zones` | `?search=&page=&page_size=&sort=&order=` |
| GET, PUT, DELETE | `/hosted-zones/{id}` | Delete also removes its records |
| GET, POST | `/hosted-zones/{id}/records` | `?search=&type=&alias=&page=&page_size=&sort=&order=`; names are normalised (`@`, `www` → full name) |
| GET | `/hosted-zones/{id}/records/export` | `?format=json\|bind` |
| POST | `/hosted-zones/{id}/records/import` | `{content}` BIND text → `{imported, skipped[]}` |
| POST | `/hosted-zones/{id}/records/bulk-delete` | `{ids[]}` |
| GET, PUT, DELETE | `/hosted-zones/{id}/records/{rid}` | |

Every value line is validated per type (IPv4/IPv6, domain names, CAA, MX/SRV numbers); invalid input returns 422. A new zone gets default NS and SOA records, which can't be deleted.

Not included: real DNS, working DNSSEC and tags tabs (placeholders), routing policies other than Simple, zone tags.
