# Covo architecture

Covo is a private group discovery and outing-planning app. Its central
question is "What are we doing today?". It is built for one friend group first,
but the data model allows many private groups.

## Shape of the system

Covo is a modular monolith with two apps:

- `apps/web`: Next.js (App Router) UI on port 3000.
- `apps/api`: FastAPI backend on port 8000, served under `/api/v1`.

Infrastructure is in `docker-compose.yml` at the repository root:

- `db`: PostgreSQL 16 with PostGIS (image `postgis/postgis:16-3.4`).
- `redis`: Redis 7, reserved for caching and background jobs.
- `api`: the FastAPI app, runs `alembic upgrade head` then uvicorn.
- `web`: the Next.js app (standalone build).

There are no microservices, queues or extra infrastructure.

## Decisions

### Modular monolith, one module per product area

`apps/api/app/modules/` holds one package per area: `auth`, `users`, `groups`,
`places`, `collections`, `outings`, `suggestions`, `votes`.

The outings module owns suggestions, votes, planning and memories as a single
lifecycle. The suggestions and votes packages are reserved. The collections
module manages lists of group saves. See [Adventures](adventures.md) for the
data model, concurrency rules and privacy boundaries.

### API layout

- `app/api/v1/router.py` includes every feature router under `/api/v1`.
- `app/api/deps.py` holds shared dependencies: `get_auth_identity` verifies the
  caller and `get_current_user` provisions/loads the local user.
- `app/core/` holds configuration, database engine and sessions, structured
  logging, request ID middleware and error handling.
- `app/db/` holds the declarative base, mixins and the model registry used by
  Alembic.
- Feature routers live with their modules:
  - `users`: `/me`
  - `groups`: `/groups/...`
  - `groups.invitations_router`: `/invitations/...`
  - `places`: `/places/...`
  - `places.group_places_router`: `/groups/{group_id}/places`

### Consistent error responses

Every error uses the same JSON shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed.",
    "request_id": "…",
    "details": []
  }
}
```

Expected errors raise `AppError(status_code, code, message)`. Unexpected errors
are logged with a stack trace and return a generic `internal_error` without
leaking details. Every request gets an `X-Request-ID` header; the same ID is
written to the log lines and the error body.

Groups hide their existence from non-members: accessing a group or its
resources without membership returns `404 group_not_found`.

### Database conventions

- UUID primary keys generated in the application, typed as `sa.Uuid` so tests
  can run on SQLite while Postgres stores real `uuid` values.
- Timezone-aware `created_at` and `updated_at` on every table.
- Enums are stored as short `VARCHAR` values with application-side validation
  and named check constraints, not native PostgreSQL enum types. This keeps
  migrations simple and values readable.
- `users.auth_subject` stores the Supabase JWT `sub` claim. It is unique and
  nullable so a user row can exist before it is linked to a login. Covo does not
  store passwords and does not copy email addresses from Supabase.
- `groups.is_private` defaults to `true`. There are no public profiles or
  follower tables.
- `group_members` is the explicit membership table. A unique constraint on
  `(group_id, user_id)` stops duplicate memberships. `role` is `owner`, `admin`
  or `member`, guarded by a check constraint. A partial unique index
  (`uq_group_members_one_owner`) allows at most one owner membership per group.
- `groups.owner_id` references the owner user. Group creation adds the owner
  membership in the same transaction. Ownership transfer demotes the old owner
  to admin and promotes the new owner in one transaction, flushing the demotion
  before the promotion so the one-owner index holds.
- `group_invitations` stores only a SHA-256 token hash, never the raw token.
  The role check forbids inviting someone as `owner`. `status` is one of
  `pending`, `accepted`, `declined`, `revoked`, `expired`. `expires_at`,
  `responded_at` and `accepted_by_id` record the lifecycle.
- `group_preferences` is one-to-one with a group: default city, currency (INR
  default), budget range and preferred category keys. Budget bounds are check
  constrained.
- Places separate Covo-owned data from provider-sourced data:
  - `places` holds only the Covo UUID, Covo category, creator, and timestamps.
  - `place_provider_data` holds provider fields (name, address, area, city,
    coordinates, rating, rating count, photo refs, provider metadata, `fetched_at`)
    as a replaceable snapshot. A unique `(provider, provider_place_id)` index
    identifies the same external place, and a unique `(place_id, provider)` index
    keeps one snapshot per provider per place. Deleting a snapshot never deletes
    the Covo place or group saves.
  - `group_saved_places` links a group to a canonical Covo place with a unique
    `(group_id, place_id)` constraint, so duplicate saves in one group are
    rejected at the database level. Different groups can save the same place.
- PostGIS is installed in the database image but no PostGIS column exists yet.
  Location search is delegated to the places provider using lat/lng, so no
  spatial column is needed until Covo stores its own geospatial data.
- `alembic/env.py` ignores reflected objects that are not in Covo's metadata,
  because the PostGIS image adds its own tables (tiger geocoder, etc.).

Migrations so far:

- `0001_initial_core`: users, groups, group_members, group_invitations,
  group_preferences.
- `0002_membership_hardening`: role/status checks, one-owner-per-group partial
  unique index, `group_invitations.accepted_by_id` with FK and index.
- `0003_places`: `places`, `place_provider_data`, `group_saved_places` with
  check constraints and indexes.

### Places provider isolation and storage rules

- `PlacesProvider` exposes search, autocomplete, details and photos. Geoapify is
  the default provider. Without its API key, Covo uses the Hyderabad guide.
  The optional Ola adapter and development fixtures are separate.
- Provider keys live only in API settings. They are never passed to the web app,
  logged or placed in error messages.
- Search results are transient. Provider data is stored only as a snapshot when
  a place is saved. Snapshots can be refreshed or removed without affecting
  Covo-owned rows.
- Geoapify provides place data. Leaflet displays OpenStreetMap tiles. Photo proxying
  is disabled by default for live providers, and map tiles are not proxied or
  cached. See `docs/places-provider.md`.
- Saving by internal `place_id` or by `provider` + `provider_place_id` resolves
  to the same canonical place. A duplicate save returns `409
  place_already_saved`; the UI treats this as an already-saved state.
- Every `/groups/{group_id}/places` endpoint checks membership first and returns
  `404 group_not_found` to non-members.

### Authentication and user provisioning

Authentication verification sits behind `app.api.deps.get_auth_identity`. It
returns an `AuthIdentity(subject, method, email?, display_name?)`:

1. Supabase JWT verification. If `SUPABASE_URL` is set, the backend fetches the
   project's JWKS and verifies asymmetric tokens (ES256/RS256). If only
   `SUPABASE_JWT_SECRET` is set, it verifies HS256 tokens. Required claims:
   `exp`, `sub`, `aud`.
2. Local development/test mode. With `AUTH_DEV_MODE=true` and
   `APP_ENV=development` or `test`, the `X-Dev-Auth-Subject` header stands in
   for a Supabase user id. This is refused at startup in staging and production.
   The frontend never uses this mode.

If neither credential is set, protected routes return `503 auth_not_configured`.

Dev header auth is active only when `AUTH_DEV_MODE=true` and neither
`SUPABASE_URL` nor `SUPABASE_JWT_SECRET` is set. Once Supabase verification is
configured, the API requires a real bearer token even if the dev flag remains on.

For local demo login, the web app enables `X-Dev-Auth-Subject` only when
Supabase is unconfigured and `NEXT_PUBLIC_DEMO_AUTH=true`. Demo identities are
kept in a cookie/localStorage and clearly labelled in the UI. This mode is for
testing only.

`get_current_user` calls `provision_user(db, identity)`. It looks up
`users.auth_subject`; if absent it creates a row with a display name derived
from verified token metadata (not client input). The unique index makes this
safe under concurrent first requests: the losing request rolls back, re-reads
the committed row and returns it. No route accepts a user id from the client as
identity.

### Group authorization rules

| Action | Owner | Admin | Member | Non-member |
| --- | --- | --- | --- | --- |
| Read group and members | Yes | Yes | Yes | 404 |
| Update name/description | Yes | Yes | 403 | 404 |
| Create/list/revoke invitations | Yes | Yes | 403 | 404 |
| Remove a plain member | Yes | Yes | 403 | 404 |
| Remove an admin | Yes | 403 | 403 | 404 |
| Remove the owner | 409 | 409 | 403 | 404 |
| Transfer ownership | Yes | 403 | 403 | 404 |
| Leave group | 409 until transfer | Yes | Yes | 404 |

A manager cannot remove themselves through the member endpoint; they use leave.
Admins cannot grant themselves ownership.

### Invitation security model

- Raw tokens come from `secrets.token_urlsafe(32)` (256 bits of entropy) and
  are returned only in the create response. The UI shows the link once.
- Only `sha256(token)` is stored in `group_invitations.token_hash` (unique).
  Tokens are never logged.
- Expiry defaults to 168 hours. A request can choose 1 to 720 hours; the
  maximum is configurable with `INVITATION_MAX_EXPIRY_HOURS`.
- New member invitations can opt into reuse. The app sets this flag for members. The database forbids reusable admin invitations. Reusable acceptance conditionally updates the pending row in the membership transaction, keeping it pending so another friend can join. Revocation serializes against the same row. The raw token is returned only at creation.
- Existing invitations and requests without the flag are single-use. Their acceptance runs an atomic conditional update:

  ```sql
  UPDATE group_invitations
  SET status = 'accepted', responded_at = now, accepted_by_id = :user
  WHERE token_hash = :hash AND status = 'pending' AND expires_at > now
  RETURNING group_id, role
  ```

  Exactly one concurrent request can claim the row. The winner inserts the
  membership in the same transaction. Losers re-read the state and get
  `409 invitation_already_used`, `410 invitation_expired` or
  `410 invitation_revoked`.
- An existing member gets `409 already_member` without consuming the invitation.
- The `(group_id, user_id)` unique constraint is the final guard against
  duplicate memberships.
- Expired invitations are marked `expired` lazily when previewed, accepted or
  listed.
- Revoking sets `status = revoked` and `responded_at`. Only pending invitations
  can be revoked.
- The public preview endpoint returns only safe group and inviter information
  (name, description, member count, inviter display name, role, expiry,
  validity). It returns no member list, email or token hash.

### Frontend

- Next.js App Router, TypeScript strict mode (`strict`,
  `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`).
- Tailwind CSS v4 with CSS variables for the design tokens.
- shadcn/ui style primitives (`components/ui/button.tsx`, `badge.tsx`,
  `card.tsx`, `skeleton.tsx`, `field.tsx`) written with
  `class-variance-authority` and `tailwind-merge`, plus `lucide-react` icons.
- A shared `AppShell` has desktop header navigation and mobile bottom tabs.
  Both provide Discover, Our Places, Outings, Memories, a group switcher and
  a profile shortcut. Switching groups replaces the in-memory SWR cache.
- Fonts are Fraunces (display) and Plus Jakarta Sans (body), loaded through
  `next/font`.
- Route groups:
  - `src/app/(app)/` contains signed-in pages and wraps them in `RequireAuth`,
    `GroupProvider`, `GroupGate` and `AppShell`.
  - `src/app/(auth)/` contains `/sign-in` and `/sign-up` in a split-screen shell.
  - `/onboarding` is the first-run screen for users with no groups.
  - `/invite/[token]` is public and shows the group preview before asking for
    sign-in.
  - `/groups/new` and `/groups/[groupId]` handle group creation and settings.
  - `/auth/callback` finishes Supabase email confirmation / OTP links.
- `src/proxy.ts` (Next.js 16 proxy convention) refreshes Supabase cookies and
  protects signed-in routes. Without Supabase configuration it redirects
  protected routes to `/sign-in`, which shows the configuration notice.
- `AuthProvider` holds the Supabase session (or the local demo session) and
  exposes sign-in, sign-up, demo sign-in, sign-out and access-token access. `GroupProvider` loads `/me` and the user's
  groups, keeps the active group in `localStorage`, and exposes refresh. The
  active group is validated against the server list on every load.
- `GroupGate` redirects users with no groups to `/onboarding` and shows a retry
  card if groups fail to load.
- Discover offers a searchable Hyderabad guide, illustrated category filters,
  personalized picks, Surprise Me and a shortcut to the next outing.
- `/places` has provider search (name, category, area), loading/empty/error/retry
  states and the active group's saved places. `/places/[placeId]` and
  `/places/p/[provider]/[externalPlaceId]` show details: photos, coordinates,
  outbound OpenStreetMap link, provider attribution, refresh and save actions.
- Provider photos load through the authenticated `/places/photo` endpoint as
  blobs. Live-provider photo proxying stays off by default; map tiles are never
  proxied or cached.
- Data that does not exist shows an empty state. No API success is faked.
- Fixture results come from the opt-in backend fixture provider and always show
  a "Fixture" badge. The frontend has no hard-coded sample place cards anymore.
- API failures surface as honest error messages. `ApiError` carries the
  backend's stable code, HTTP status and request id.

### Development tooling

- Backend: Pytest. Model tests and API tests use in-memory SQLite; the
  concurrent invitation acceptance test uses a temporary SQLite file with two
  threads. JWT tests sign HS256 tokens with a test secret.
- Frontend: ESLint (`next/core-web-vitals`, `next/typescript`),
  `tsc --noEmit`, `next build`, and Node's built-in test runner for pure auth,
  invitation, active-group and API-client logic (`npm test`).
- No test-only endpoints exist in the application. Tests that need a route
  build a small throwaway app or override dependencies.
