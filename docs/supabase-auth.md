# Supabase Auth integration

Covo does not implement its own login flow and never stores passwords.
Supabase Auth issues access tokens; the FastAPI backend verifies them. The
Next.js app uses `@supabase/ssr` so the session lives in cookies and can be
refreshed by the proxy on every request.

## Current state

- Sign-up, sign-in and sign-out screens exist at `/sign-up` and `/sign-in`.
- The Next.js `src/proxy.ts` refreshes the Supabase session and redirects
  unauthenticated visitors away from signed-in routes.
- The browser API client (`src/lib/api-client.ts`) sends
  `Authorization: Bearer <access_token>` on every protected request.
- The API verifies the token behind `app.api.deps.get_auth_identity`, then
  `get_current_user` turns the verified `sub` into a local `users` row on first
  use. Repeated and concurrent first requests are idempotent.
- Invitation previews are public by design; accepting an invitation requires a
  verified token.
- If Supabase settings are missing, the auth pages show a clear setup notice
  and the form is disabled, unless the explicit local demo login is enabled
  (see below). Real Supabase sign-in is never faked.

## 1. Create and configure the Supabase project

1. Create a project at https://supabase.com.
2. In **Authentication → Providers**, keep **Email** enabled.
3. In **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` for local development.
   - **Redirect URLs**: add `http://localhost:3000/auth/callback` and
     `http://localhost:3000/auth/recovery` (and the same
     paths on your production origin when you deploy).
4. In **Project Settings → API**, copy:
   - the **Project URL**
   - the **anon / publishable key** (browser-safe)
   - optionally the legacy **JWT secret** if your project still signs tokens
     with HS256. Newer projects use asymmetric keys fetched from JWKS.

Never put the `service_role` key in any `NEXT_PUBLIC_*` variable or in the web
app. Covo only needs the public anon key.

## 2. Environment variables

Add these to the root `.env` (copy from `.env.example`):

```env
# Backend verification
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_JWT_AUDIENCE=authenticated
# Legacy projects only; prefer SUPABASE_URL:
# SUPABASE_JWT_SECRET=<project JWT secret>

# Frontend (browser-safe)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
# Canonical public app URL for email callback links and redirects.
APP_ORIGIN=http://localhost:3000
NEXT_PUBLIC_APP_ORIGIN=http://localhost:3000
```

Use `http://localhost:3000` in your browser, not `0.0.0.0:3000`. The app
normalizes `0.0.0.0` to `localhost` for redirect locations, but cookies are
stored per host. Start sign-up on the same host that the callback uses.

`AUTH_DEV_MODE` must stay `false` for real sign-in.

With Docker Compose, `NEXT_PUBLIC_*` values are baked into the web build. Pass
them as Compose build args (already wired in `docker-compose.yml` from `.env`)
and rebuild after changing them:

```bash
docker compose build web
docker compose up -d web
```

When running the Next.js dev server locally, restart `npm run dev` after changing
`.env` values that the web app reads.

## 3. How the flow works

### Sign up

1. `/sign-up` calls `supabase.auth.signUp({ email, password })`. An optional
   display name is stored in Supabase user metadata (`display_name`).
2. In the Supabase dashboard go to Authentication → Sign In / Providers,
   turn **Confirm email** off and save. Keep the email/password provider on.
   Verify that the project's public Auth settings report `mailer_autoconfirm: true`.
   Supabase returns a session immediately. Covo opens the pending invite or
   onboarding without another password prompt. With confirmation enabled the
   provider sends a link instead and Covo must wait for a valid session.
3. Email ownership is unverified in this configuration. Never use an email
   match to grant private group access. Membership uses the user's ID.

### Login notices and recovery

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` and, if needed, `SMTP_USER` and
`SMTP_PASSWORD` in the root .env for the API. Recreate the API container.
Port 465 uses implicit TLS and other ports use STARTTLS. Without a host and
sender, notices are disabled. The first /me request within five minutes of a
password login schedules one informational message per signed session ID.
Delivery is best effort, with no retry, and never required to open Covo.

Forgot password uses Supabase's own recovery email service on explicit request.
Open the newest link once in the same browser or paste the unopened recovery link into the waiting form. The callback exchanges the code or
verifies the OTP, then opens /reset-password with a session.

### Sign in and session persistence

1. `/sign-in` calls `supabase.auth.signInWithPassword`.
2. `@supabase/ssr` stores the session in cookies.
3. `src/proxy.ts` calls `supabase.auth.getUser()` on page requests, refreshes
   expired access tokens, and writes updated cookies back to the response.
4. Signed-in routes redirect to `/sign-in?next=...` when there is no session;
   `/sign-in` and `/sign-up` redirect to `/` (or `next`) when a session exists.
5. The `next` parameter is validated as a same-origin path to prevent open
   redirects.
6. The proxy does not handle `/auth/callback`; the callback route owns its
   cookies and response.

### Calls to the API

1. `apiFetch` gets the current session from the browser Supabase client and
   sends the access token as `Authorization: Bearer <token>`.
2. The backend verifies the JWT:
   - `SUPABASE_URL` set: signing keys come from
     `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` (ES256/RS256), cached for
     5 minutes.
   - Only `SUPABASE_JWT_SECRET` set: legacy HS256 verification.
   - Required claims: `exp`, `sub`, `aud` (`authenticated` by default).
3. The verified `sub` is the only identity input. User ids supplied in request
   bodies, query strings or headers are never trusted for identity.
4. `get_current_user` loads the local `users` row by `auth_subject`, creating it
   on the first authenticated call. The unique index on `auth_subject` plus a
   retry-on-conflict handles repeated and concurrent provisioning safely. The
   initial display name comes from token metadata (`user_metadata.full_name`,
   `name`, `display_name`), then the email local part, then `"Covo member"`.
5. Auth errors use the shared error shape:
   - `401 not_authenticated` — no bearer token
   - `401 invalid_token` — bad signature, malformed, wrong audience, missing subject
   - `401 token_expired` — expired token
   - `503 auth_not_configured` — neither Supabase setting is present on the API

## 4. Local development without Supabase

### Explicit demo login for testing

For local testing before Supabase exists, set these in `.env` and rebuild:

```env
APP_ENV=development
AUTH_DEV_MODE=true
NEXT_PUBLIC_DEMO_AUTH=true
```

Leave `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` empty. `/sign-in` then shows a green
**Demo login is on** notice and a **Demo email** field (default
`demo@covo.local`). Clicking **Enter demo workspace** creates a demo session:

- The browser stores the chosen demo identity in a cookie and localStorage.
- `src/proxy.ts` allows protected routes while that cookie exists.
- API calls send `X-Dev-Auth-Subject: <demo email>` instead of a bearer token.
- The API accepts it only when `AUTH_DEV_MODE=true` and no Supabase verifier is
  configured.
- The UI labels the session as demo (sign-in notice, sidebar and Profile).

Use different demo emails in separate browser profiles to test invitations and
membership. Demo users and groups live in the local Covo database and can be
removed by resetting the database volume.

Demo mode turns off automatically when both `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. The API ignores the dev header once
either `SUPABASE_URL` or `SUPABASE_JWT_SECRET` is configured, even if
`AUTH_DEV_MODE` is still true. Never enable `NEXT_PUBLIC_DEMO_AUTH` in a
production build.

### Plain setup notice (no Supabase, no demo)

Without Supabase and without demo mode, `/sign-in` and `/sign-up` show a setup
notice with disabled forms, and protected routes redirect to `/sign-in`.
Invitation preview pages still load, but joining requires sign-in.

### Backend-only dev auth

For backend tests and curl work, `AUTH_DEV_MODE=true` with
`APP_ENV=development` or `test` makes the API accept an
`X-Dev-Auth-Subject` header instead of a JWT (when Supabase is unconfigured):

```bash
curl -H "X-Dev-Auth-Subject: local-dev-user" http://localhost:8000/api/v1/me
curl -H "X-Dev-Auth-Subject: local-dev-user" \
  -H "Content-Type: application/json" \
  -d '{"name":"Hyderabad Crew"}' \
  http://localhost:8000/api/v1/groups
```

The API refuses to start if `AUTH_DEV_MODE=true` outside
`development`/`test`. The frontend never sends `X-Dev-Auth-Subject`.

## 5. Invitations and authentication

- `GET /api/v1/invitations/{token}/preview` is public. It returns only the
  group name, description, member count, inviter display name, role, expiry and
  validity. It never returns member lists, emails or the token hash.
- `/invite/{token}` shows the preview. If the visitor is not signed in, the
  join button becomes **Sign in to join** / **Create an account**, both with a
  `next=/invite/{token}` return path.
- After sign-in, `POST /api/v1/invitations/accept` requires a verified bearer
  token. The authenticated local user joins the group and is redirected to that
  group's settings page.

## 6. Still to do

- Change password from account settings.
- Invitation delivery by email. Links are copied/shared manually for now.
- Optional magic-link sign-in UI. The callback route already handles OTP links.
- Rate limiting on sign-in and invitation endpoints beyond what Supabase and
  the database provide.
- Production redirect URLs and cookie hardening are deployment tasks.
