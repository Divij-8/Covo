# Covo

Covo helps a private group of friends answer one question: **"What are we doing
today?"** Discover places, save favourites together, suggest and vote, plan
outings and map motorcycle rides.

[Product vision and roadmap](docs/product-vision.md) guides product, design and engineering decisions.
The following increments are implemented:

1. A working foundation: polished app shell and Discover page, FastAPI backend,
   initial database schema and migrations, local + Docker setup.
2. Authentication, private groups and membership: Supabase Auth sign-in/sign-up,
   protected routes, first-run onboarding, group creation, a group switcher,
   group settings, member/role management and secure invitation links.
3. Places and discovery: provider-backed search by name, category and location,
   place details, save to the selected private group, shared group saved places
   and duplicate-safe saving.
4. Shared collections in Our Places. Any group member can create a collection,
   edit its places, rename it or delete it. A place can belong to several
   collections. Deleting a collection keeps every group save.

5. Private suggestions and outings. Vote, compare available times, confirm a
   plan, RSVP, build multi-day routes and track contributions in rupees.
6. Memories. Complete a plan to open a group album, timeline and map.
7. Discovery. A Hyderabad guide, interactive maps and local recommendations
   work without a live place key. [Read the workflow and limits](docs/adventures.md).

Current audience: one private friend group in Hyderabad. Groups are private by
default. Covo is not a public social network.

## Repository structure

```
covo/
├── apps/
│   ├── api/                    FastAPI backend
│   │   ├── app/
│   │   │   ├── api/            deps.py (auth + user provisioning), v1 router, health
│   │   │   ├── core/           config, database, logging, middleware, errors
│   │   │   ├── db/             base mixins, model registry
│   │   │   ├── modules/        auth, users, groups, places, collections (implemented);
│   │   │   │                   outings (includes ideas, votes and memories)
│   │   │   └── main.py
│   │   ├── alembic/            migration environment + migrations 0001 through 0006
│   │   ├── tests/              pytest suite
│   │   ├── Dockerfile
│   │   └── pyproject.toml
│   └── web/                    Next.js frontend
│       ├── src/
│       │   ├── app/            route groups:
│       │   │   ├── (app)/      Discover, Our Places, Outings, Memories, Profile, groups
│       │   │   ├── (auth)/     sign-in, sign-up
│       │   │   ├── onboarding/ first-run experience
│       │   │   ├── invite/[token]/ invitation acceptance
│       │   │   └── auth/callback/ Supabase email callbacks
│       │   ├── components/     AppShell, auth, groups, invitations, Discover, UI
│       │   ├── lib/            API client, Supabase clients, types, helpers
│       │   └── proxy.ts        session refresh + route protection
│       ├── public/
│       ├── Dockerfile
│       └── package.json
├── packages/
│   └── shared/                 reserved for shared contracts (empty for now)
├── infrastructure/             reserved for deployment config (empty for now)
├── docs/
│   ├── architecture.md         decisions and system shape
│   ├── places-provider.md      provider choice, storage limits and photo rules
│   └── supabase-auth.md        Supabase Auth setup and flows
├── docker-compose.yml          db (PostGIS), redis, api, web
├── .env.example
└── README.md
```

## Prerequisites

- Docker with Docker Compose (easiest path), or:
  - Node.js 20.9 or newer and npm
  - Python 3.12 or newer
  - PostgreSQL 16 with PostGIS (for the API database)
- A Supabase project for real sign-in. Without it the app builds and runs, but
  the auth pages show a setup notice and no login is faked.

## Quick start with Docker Compose

```bash
cp .env.example .env
# Fill in the Supabase values in .env (see docs/supabase-auth.md).
docker compose up --build
```

Then open:

- Web app: http://localhost:3000 (redirects to `/sign-in`)
- API docs (development only): http://localhost:8000/docs
- Health check: http://localhost:8000/api/v1/health

The API container runs `alembic upgrade head` before it starts.

If host port 5432 is already in use, set `POSTGRES_PORT=5433` and change the port
in `DATABASE_URL` in `.env` to `5433` before you start.

Supabase `NEXT_PUBLIC_*` values are baked into the web build and passed as
Compose build arguments from `.env`. After changing them, run
`docker compose build web` and restart the web service.

## Production

[Open Covo](https://covo-hyd.vercel.app) or check [API readiness](https://covo-hyd-api.vercel.app/api/v1/health/ready).
The two Vercel projects use the contents of `apps/web` and `apps/api` respectively as their deployment roots.
GitHub Actions runs tests, type checking, lint, a build and migration compilation.
Publishing is manual until the Vercel account is linked to GitHub.

- Keep `AUTH_DEV_MODE`, `NEXT_PUBLIC_DEMO_AUTH` and fixture access off. Set `APP_ENV=production`.
- Set `CORS_ORIGINS`, `APP_ORIGIN` and `NEXT_PUBLIC_APP_ORIGIN` to the canonical HTTPS web origin. Use the API origin for `NEXT_PUBLIC_API_BASE_URL`.
- Use the same Supabase project for `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and its publishable key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Supabase Postgres holds the private tables in schema `covo`. Keep this schema outside the Data API. Only the backend needs the restricted runtime role and pooled `DATABASE_URL`. Never give it DDL permissions.
- Before a schema release, back up the database and review the SQL from `alembic upgrade <current_revision>:head --sql` in apps/api. Apply as the migration owner with the search path set to `covo` and grant only required access to new tables. Verify the Alembic revision and API readiness before publishing.
- Configure Supabase Auth with the HTTPS site URL and allow the production paths `/auth/recovery` and `/auth/callback`. Test recovery using an authorized inbox. Supabase Auth mail is separate from the API's optional SMTP login alerts.
- Without an Ola Maps key the API searches the built-in Hyderabad guide. Add `OLA_MAPS_API_KEY` only in the API project for live search.
- After release, check sign-in, group creation, guide search and outsider denial. To roll back app code, promote the previous compatible production deployment in each Vercel project. Database changes require a separate migration plan.

## Demo login (local testing only)

You can test the full group flow before adding Supabase. Demo mode is off by
default and is never for production.

1. In `.env`, set:

   ```env
   APP_ENV=development
   AUTH_DEV_MODE=true
   NEXT_PUBLIC_DEMO_AUTH=true
   ```

   Leave the Supabase values empty.
2. Rebuild and start the stack: `docker compose up -d --build`.
3. Open http://localhost:3000/sign-in. The page shows a green **Demo login is
   on** notice.
4. Keep the default demo email (`demo@covo.local`) or enter any short
   email-like name, then click **Enter demo workspace**. No password is needed.
5. To test inviting a friend, open a private window, use a different demo email
   (for example `friend@covo.local`), and open the invite link.

Safety rules:

- Demo mode turns off automatically as soon as both Supabase frontend settings
  exist.
- The API refuses `AUTH_DEV_MODE=true` outside `development`/`test`.
- The API ignores the demo header when Supabase verification is configured.
- Demo sessions are labelled in the UI. They are not real authentication.

## Supabase setup (short version)

1. Create a Supabase project.
2. Enable the **Email** provider.
3. Under **Authentication → URL Configuration**, set the Site URL to
   `http://localhost:3000` and add
   `http://localhost:3000/auth/callback` to the Redirect URLs.
4. Copy the Project URL and anon/publishable key into `.env`:

   ```env
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_JWT_AUDIENCE=authenticated
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
   ```

5. Never put the `service_role` key in the frontend or in `NEXT_PUBLIC_*`.

Full steps, including legacy HS256 setup, local development notes and the
invitation auth flow, are in [docs/supabase-auth.md](docs/supabase-auth.md).

## Local development

### 1. Infrastructure

Start only the database and Redis:

```bash
cp .env.example .env
docker compose up -d db redis
```

### 2. Backend (FastAPI)

```bash
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Check:

```bash
curl http://localhost:8000/api/v1/health
# {"status":"ok","service":"Covo API","version":"0.1.0","environment":"development"}

curl http://localhost:8000/api/v1/health/ready
# {"status":"ok","checks":{"database":"ok"}}
```

### 3. Frontend (Next.js)

In a second terminal:

```bash
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

`NEXT_PUBLIC_API_BASE_URL` in the root `.env` sets the API address. In Docker,
pass the public URL with the `NEXT_PUBLIC_API_BASE_URL` build argument (Compose
does this for you).

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `APP_ENV` | api | `development` | `development`, `test`, `staging` or `production` |
| `CORS_ORIGINS` | api | `http://localhost:3000` | Comma-separated allowed browser origins |
| `API_HOST` / `API_PORT` | local api | `0.0.0.0` / `8000` | Bind address for local uvicorn runs |
| `LOG_LEVEL` | api | `INFO` | Log verbosity (JSON log lines) |
| `DATABASE_URL` | api, alembic | `postgresql+psycopg://covo:covo@localhost:5432/covo` | PostgreSQL connection string |
| `POSTGRES_PORT` | compose | `5432` | Host port mapped to Postgres |
| `REDIS_URL` | compose | `redis://localhost:6379/0` | Reserved for caching and jobs |
| `SUPABASE_URL` | api | empty | Supabase project URL for JWKS verification |
| `SUPABASE_JWT_SECRET` | api | empty | Legacy HS256 secret (alternative to `SUPABASE_URL`) |
| `SUPABASE_JWT_AUDIENCE` | api | `authenticated` | Expected JWT audience |
| `AUTH_DEV_MODE` | api | `false` | Dev/test header auth for backend testing only; refused outside development/test |
| `INVITATION_DEFAULT_EXPIRY_HOURS` | api | `168` | Default invite link lifetime (7 days) |
| `INVITATION_MAX_EXPIRY_HOURS` | api | `720` | Maximum invite link lifetime (30 days) |
| `PLACES_PROVIDER` | api | `ola_maps` | Places provider adapter: `ola_maps`, `fixture` or `none` |
| `OLA_MAPS_API_KEY` | api only | empty | Server-side Ola Maps key; never give it to the web app |
| `OLA_MAPS_BASE_URL` | api | `https://api.olamaps.io` | Ola Maps API base URL |
| `PLACES_FIXTURE_ENABLED` | api | `false` | Development/test fixture provider; refused in production |
| `PLACES_DEFAULT_LOCATION` | api | `Hyderabad` | Default search area label |
| `PLACES_DEFAULT_LAT` / `PLACES_DEFAULT_LNG` | api | `17.3850` / `78.4867` | Default search centre |
| `PLACES_DEFAULT_RADIUS_M` | api | `10000` | Default search radius in metres |
| `PLACES_PHOTO_PROXY_ENABLED` | api | `false` | Allow server-side photo proxy for live providers; keep false for Ola until confirmed |
| `PLACES_HTTP_TIMEOUT_SECONDS` | api | `8` | Provider request timeout |
| `NEXT_PUBLIC_API_BASE_URL` | web | `http://localhost:8000` | API base URL seen by the browser |
| `API_BASE_URL` | web (server) | falls back to `NEXT_PUBLIC_API_BASE_URL` | Server-side API URL; Compose sets `http://api:8000` inside the web container |
| `NEXT_PUBLIC_SUPABASE_URL` | web | empty | Public Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | empty | Public Supabase anon/publishable key |
| `NEXT_PUBLIC_DEMO_AUTH` | web | `false` | Local demo login when Supabase is not configured; never enable in production |

## Database and migrations

Alembic reads `DATABASE_URL` from the root `.env` (or the process environment).

```bash
cd apps/api
source .venv/bin/activate

alembic upgrade head                                  # apply migrations
alembic current                                       # show current revision
alembic revision --autogenerate -m "add places"       # create a migration
alembic downgrade -1                                  # roll back one step
```

Migrations:

- `0001_initial_core` creates `users`, `groups`, `group_members`,
  `group_invitations`, `group_preferences`.
- `0002_membership_hardening` adds role/status check constraints, a partial
  unique index allowing one owner membership per group, and
  `group_invitations.accepted_by_id` with its foreign key and index.
- `0003_places` adds `places` (Covo-owned), `place_provider_data` (replaceable
  provider snapshots) and `group_saved_places` (group saves with a unique
  `(group_id, place_id)` constraint).

- `0004_collections` adds collections and group-scoped links to saved places.
  Removing a group save clears its links in all collections.
- `0005_outings` adds outings, private photos and place marks.
- `0006_login_notices` records session IDs to prevent duplicate notices.

See `docs/architecture.md` and `docs/places-provider.md` for design and
provider-storage decisions.

## Authentication and groups

- `/sign-up` and `/sign-in` use Supabase Auth email/password.
- The Next.js proxy refreshes the session cookie and protects signed-in routes.
- The API verifies Supabase JWTs and provisions a local `users` row on first
  authenticated use. The verified `sub` is the only identity input.
- A signed-in user with no groups lands on `/onboarding`, with options to
  create a group or open an invite link.
- The app shell (desktop navigation and mobile header) has a group switcher. It
  shows the current group, other groups, and a create-group action.
- `/groups/[groupId]` shows group settings: name/description, members and
  roles, invite link creation (copy, WhatsApp, native share), revoke, remove
  member, transfer ownership and leave group.
- `/invite/[token]` shows a safe preview. Joining requires sign-in. New member links from the app can be shared in a group chat. Admin links work once.

## API endpoints

All routes are under `/api/v1`. Protected routes need
`Authorization: Bearer <Supabase access token>`.

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` | none | Liveness |
| GET | `/health/ready` | none | Database readiness |
| GET | `/me` | user | Provision/read local profile |
| PATCH | `/me` | user | Update display name |
| POST | `/groups` | user | Create private group; caller becomes owner |
| GET | `/groups` | user | Groups the caller belongs to, with role |
| GET | `/groups/{group_id}` | member | Group details |
| PATCH | `/groups/{group_id}` | owner/admin | Update name and description |
| GET | `/groups/{group_id}/members` | member | List members and roles |
| DELETE | `/groups/{group_id}/members/{user_id}` | owner/admin | Remove member with role protections |
| POST | `/groups/{group_id}/leave` | member (not owner) | Leave group |
| POST | `/groups/{group_id}/transfer-ownership` | owner | Promote another member to owner |
| POST | `/groups/{group_id}/invitations` | owner/admin | Create invitation, optionally reusable for members. Raw token returned once |
| GET | `/groups/{group_id}/invitations` | owner/admin | List invitations (no raw tokens) |
| POST | `/groups/{group_id}/invitations/{invitation_id}/revoke` | owner/admin | Revoke a pending invitation |
| GET | `/invitations/{token}/preview` | none | Safe public preview; no member list or emails |
| POST | `/invitations/accept` | user | Atomically consume link and join group |
| GET | `/places/search` | user | Search provider by `q`, `category`, `location`, `lat`, `lng`, `radius_m` |
| GET | `/places/lookup` | user | Live provider details for `provider` + `provider_place_id` |
| GET | `/places/{place_id}` | user | Stored Covo place with provider snapshot |
| GET | `/places/photo` | user | Auth photo proxy; off for live providers by default |
| POST | `/places/{place_id}/refresh` | member of a saving group | Refresh provider snapshot; keeps group saves |
| DELETE | `/places/{place_id}/provider-data` | member of a saving group | Remove provider snapshot; keeps group saves |
| POST | `/groups/{group_id}/places` | member | Save by internal `place_id` or provider id; duplicate returns `409 place_already_saved` |
| GET | `/groups/{group_id}/places` | member | Saved places shared by the group; optional `category` filter |
| DELETE | `/groups/{group_id}/places/{place_id}` | member | Remove a saved place from the group |

Errors use one shape:
`{"error":{"code":"…","message":"…","request_id":"…","details":[…]}}`.

## Invitation security model

- Tokens are 256-bit random values from `secrets.token_urlsafe(32)`.
- Only the SHA-256 hash is stored. The raw token appears once in the create
  response; the UI shows the link once.
- Links expire after seven days by default. After creating a group, select **Invite friends** and **Share on WhatsApp**. Anyone with the link can join as a member until expiry or revocation, even if it was forwarded. Revoke it in group settings when everyone has joined. Revocation preserves existing memberships.
- The app requests `reusable: true` for member links. Older links, API requests without the flag and admin invites are single-use.
- Owners and admins can create and revoke links; invite roles are `member` or
  `admin`, never `owner`.
- Revoked, expired, used and unknown links are rejected with clear errors.
- Preview exposes only group name, description, member count, inviter display
  name, role, expiry and validity.
- No email delivery yet. Links can be copied, shared through WhatsApp or sent
  through the device share sheet.

## Tests and checks

Backend:

```bash
cd apps/api
source .venv/bin/activate
pytest
```

Places API/provider tests use the fixture provider or mocked HTTP responses.
They do not call a live provider.

Frontend:

```bash
cd apps/web
npm test
npm run typecheck
npm run lint
npm run build
```

Docker Compose config check:

```bash
docker compose config --quiet
```

## Places provider and development fixtures

Places search and details use a provider adapter. The configured provider is
Ola Maps. Add `OLA_MAPS_API_KEY` to the root `.env` to enable live search.
Without a key, the default adapter falls back to the small Covo guide. The key is
read only by the API and is never passed to the browser.

Development fixtures are opt-in and off by default:

```env
APP_ENV=development
PLACES_PROVIDER=fixture
PLACES_FIXTURE_ENABLED=true
```

Fixture rows are named "Sample … (Fixture)" and show a Fixture badge. The API
refuses fixture mode in production. The fixture provider is isolated in
`apps/api/app/modules/places/providers/fixture.py`.

Ola Maps terms do not clearly permit storing place data, so search results are
not stored. Saving a place stores a small provider snapshot that can be
refreshed or removed without losing Covo group data. Photo proxying for live
providers is off by default. See `docs/places-provider.md` for the exact
clauses, unresolved restrictions and questions for Ola.

## Current scope

Implemented:

- Places discovery with six categories (Food, Cafés, Activities, Viewpoints,
  Hidden Gems, Ride Destinations), search by name, category and location,
  provider-backed results, detail pages with photos/map link/attribution,
  save to the selected group, shared saved places and duplicate-safe saving.
- Provider isolation: Ola Maps adapter, opt-in fixture provider, replaceable
  provider snapshots and clearly separated Covo/provider data.
- Shared collections with group-specific names and membership checks.
- App shell with desktop navigation, mobile bottom navigation and group switcher.
- Discover, Our Places, Outings and Profile pages with loading, error, not-found
  and empty states; Profile shows the signed-in account and API status.
- FastAPI app with config, database sessions, health and readiness endpoints,
  `/api/v1` versioning, structured errors, request IDs, JSON logging and CORS.
- Supabase Auth sign-up, sign-in, sign-out, session refresh, protected routes,
  password recovery, optional login notices and first-run onboarding. See [Supabase setup](docs/supabase-auth.md) for instant sign-up and SMTP.
- Backend JWT verification, idempotent user provisioning, `/me` profile read
  and display-name update.
- Private groups: create, list, details, update, members, leave, remove member,
  transfer ownership, strict role checks and group isolation.
- Invitations: secure token generation, hashed storage, expiry, reusable member links, single-use admin links,
  atomic acceptance, revocation, safe preview and authenticated join flow.
- Migrations `0001_initial_core`, `0002_membership_hardening`, `0003_places`, `0004_collections`, `0005_outings`, `0006_login_notices` and `0007_reusable_invites`.
- Docker Compose for Postgres/PostGIS, Redis, API and web.

Not implemented yet:

- Email delivery for invitations (links are copied/shared manually).
- Change password from account settings.
- PostGIS columns and geospatial search (the extension is enabled in the image;
  places currently delegate location search to the provider).
- Live provider verification with a real Ola Maps key (only mocked HTTP and the
  fixture provider were tested).
- Redis usage (service exists, no code uses it yet).
- Automatic production deployment from GitHub.

## Development notes

- Backend tests do not need Docker or Postgres. They use in-memory SQLite and
  for the concurrent invitation test a temporary SQLite file.
- `AUTH_DEV_MODE=true` is for backend tests and the local demo login only.
  The frontend sends the dev header only when `NEXT_PUBLIC_DEMO_AUTH=true` and
  Supabase settings are absent.
- No secrets belong in this repository. `.env` is gitignored.
