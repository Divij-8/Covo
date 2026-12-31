# Places in Covo

## Google Maps ratings and venue photos

Enable [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/cloud-setup)
on a billing-enabled Google Cloud project. Restrict a server key to this API,
set usage quotas, and add `GOOGLE_PLACES_API_KEY` as a sensitive variable on
the API project. Redeploy the API and web changes. Locally, set it in the root
`.env` and recreate the API container. The isolated demo disables Google.

The guide reports `google_enabled`. When enabled, visible cards call the
authenticated `GET /api/v1/places/google` with provider and place ID. Covo
resolves the existing listing and requests [Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search)
with the venue name, area and venue coordinates. A unique nearby name match
can supply the Google Maps score, rating count and listing link. For guide
entries and listings without photos, Covo can also request one
[Place Photo](https://developers.google.com/maps/documentation/places/web-service/place-photos).
Search and photo requests may incur charges. No group records or user GPS
coordinates are included in Google queries.

Google content is displayed separately from OpenStreetMap, with attribution,
and excluded from stored snapshots. See [Google’s display policies](https://developers.google.com/maps/documentation/places/web-service/policies).
Missing credentials, ambiguous results and failures leave a Google Maps
search link. Bundled category images provide illustrative fallback photos.

## Trending around Hyderabad

`GET /api/v1/places/trending` checks English Wikipedia’s Hyderabad tourist
attractions category for geotagged entries with Commons photos. Each API
process refreshes on demand after six hours. Discover checks hourly while
open. The ranking compares two consecutive seven-day windows of complete
pageviews, with at least 35 prior views. It measures reading interest only.
The section hides on missing data. Saved snapshots remain accessible if
the ranking changes or Wikimedia is unavailable.

## Geoapify setup

The API defaults to `PLACES_PROVIDER=geoapify`. Create a key in
[Geoapify MyProjects](https://myprojects.geoapify.com/) and set `GEOAPIFY_API_KEY`
as a sensitive Production variable on the API project. Redeploy the API.
For local use, set the same variable in the root `.env` and run
`docker compose up -d --build api`. Remove any old `PLACES_PROVIDER=ola_maps` override.

Without a key, the Hyderabad guide handles searches and the web client skips live
autocomplete. The isolated demo continues to use fixtures. The browser never needs
the key. Keep it out of public environment variables and version control.

| Action | Geoapify API |
| --- | --- |
| Type at least three characters and pause for 350 ms | [Address Autocomplete](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) |
| Search by name or resolve a new area for category browsing | [Forward Geocoding](https://apidocs.geoapify.com/docs/geocoding/) |
| Find cafés, restaurants, viewpoints and other categories within a radius | [Places](https://apidocs.geoapify.com/docs/places/) |
| Open or save a new result by ID | [Place Details](https://apidocs.geoapify.com/docs/place-details/) |

Geocoding uses an India filter and a proximity bias. Category queries use a
circle around the configured Hyderabad center or selected area. GeoJSON points
are longitude first. A selected area can require an additional geocoding call.

The API keeps suggestions and search results transient. Group saves retain a
normalized snapshot keyed by provider and place ID. Existing guide saves stay
accessible. Geoapify search does not supply the photography in Discover.
Keep the Geoapify and OpenStreetMap credits visible and review the
[provider terms](https://www.geoapify.com/terms-and-conditions/) when changing usage.

### Verify a deployment

Sign in and check that `/api/v1/places/guide` returns `autocomplete_enabled: true`.
Search for Charminar, open a suggestion, then search cafés in Banjara Hills.
Check that the search response identifies `geoapify`, place pins are in the
expected area and a saved result opens from the correct private group.

## Optional Ola Maps adapter

Only deployments that explicitly select `PLACES_PROVIDER=ola_maps` use Ola.
The following provider-specific notes apply to that adapter.

### What the Ola Maps terms say (checked 2026-12-24)

Sources:

- Platform Terms of Use: https://maps.olakrutrim.com/legal/terms-and-conditions
- Terms PDF: https://maps.olakrutrim.com/legal-docs/terms-conditions-2026.pdf
- Places Photos API:
  https://maps.olakrutrim.com/docs/places-apis/photos-api

Relevant clauses in Section 1 of the terms:

- Section 4(b): Ola Content may be used only for the purposes and in the manner
  specified in the terms, Commercial Terms, Documentation or a separate written
  agreement.
- Section 6(a)(IX): Ola Products must not be exposed to open source, open
  content or open database licenses.
- Section 6(a)(X): You must not modify Ola Content or provide Ola Content to
  another person or entity.
- Section 6(a)(XI): Incorrect attribution is prohibited.
- Section 6(a)(XV): Ola Products must not be used with machine learning or AI
  systems.
- Section 11(c): After termination, all Ola Products and backup copies must be
  deleted within 30 days.
- Section 15: Attribution must be to "Ola Maps" and make clear the data is
  available under the Open Database License. Making "Ola Maps" a link to
  https://www.openstreetmap.org/copyright satisfies this guidance.

### Storage conclusion

The Ola terms do **not** explicitly grant or explicitly ban storing place
names, addresses, coordinates, ratings, photo references or other place details
in an application database. They restrict use to the permitted purposes and
forbid modifying, redistributing or providing Ola Content to others. Caching
and storage are not clearly allowed.

Because of this, Covo does **not** assume permanent Ola data retention:

- Search and lookup results are fetched live and not written to the database.
- Saving a place stores one minimal provider snapshot (name, address, area,
  city, coordinates, rating, rating count, photo references, provider metadata,
  `fetched_at`) in a separate table.
- The snapshot can be refreshed or deleted without deleting the Covo place or
  any group save.
- All provider-sourced fields live in `place_provider_data`. Covo-owned fields
  live in `places` and `group_saved_places`.
- Saved places disappear from provider-backed views if provider data is removed,
  but the Covo category and group save remain.

### Photo and map restrictions (checked separately)

- **Photos:** The Photos API returns photo references and serves image bytes.
  The terms do not clearly allow proxying or caching photo bytes. Covo's photo
  endpoint is therefore disabled for live providers by default
  (`PLACES_PHOTO_PROXY_ENABLED=false`). When disabled, the UI shows a
  placeholder. If enabled after written permission, photos are streamed on
  demand with `Cache-Control: no-store` and are not stored.
- **Map tiles:** Ola tiles and OSM tiles may not be proxied or cached without
  permission. Covo does not load or proxy third-party tiles. The detail page
  draws a simple coordinate marker and links out to OpenStreetMap. OSM tile
  usage policy: https://operations.osmfoundation.org/policies/tiles/.
- **Attribution:** Every provider-backed view shows "Ola Maps" linked to
  https://www.openstreetmap.org/copyright. Fixture data is labelled as Covo
  development fixtures, not real places.

### Questions to send Ola Maps

Ask maps-support@olakrutrim.com or the account manager in writing:

1. May Covo store place names, addresses, coordinates, ratings and category
   labels returned by Ola Maps Places APIs in its own database?
2. If yes, for how long, and must the data be refreshed or deleted on
   termination? Does Section 11(c) apply to stored snapshots?
3. May Covo display Ola photo content by server-side proxy without storing it?
   May it cache photo bytes?
4. May Covo store `place_id` values indefinitely to link saved places?
5. Do the commercial or free-plan terms add storage or caching rules not in the
   general terms?
6. Is a separate written agreement available for a small private-group app in
   India?

### Ola search integration

The [Ola Places reference](https://maps.olakrutrim.com/apidocs) defines three calls used by Covo.

- Discover sends an authenticated suggestion request after at least three characters and a 350 ms pause. The API calls `/places/v1/autocomplete` with a location bias. Guide suggestions remain available during outages.
- Submitted queries and category searches use `/places/v1/textsearch`. This provides coordinates for the results map.
- Selecting a new result or saving it uses `/places/v1/details/advanced` with the provider place ID.

Set `OLA_MAPS_API_KEY` as a sensitive Production variable on the API project and redeploy the API. Locally, set it in the root .env and recreate the API container. With no key, the app serves the Hyderabad guide and skips live suggestions. Verify the guide reports `autocomplete_enabled`, then check a suggestion, full search and detail lookup from a signed-in session.

## Fixtures

The fixture provider (`providers/fixture.py`) is isolated and disabled by
default:

- `PLACES_PROVIDER=fixture` requires `PLACES_FIXTURE_ENABLED=true`.
- `PLACES_FIXTURE_ENABLED=true` is refused in production.
- Fixture names end in "(Fixture)" and every fixture card shows a Fixture badge.
- Tests use the fixture provider or mocked HTTP responses, not a live key.

## Secrets

The FastAPI process reads the selected provider key. It is never sent to the
web container or browser, never placed in `NEXT_PUBLIC_*`, never logged, and
never included in error messages.

## Discover nearby

Discover uses the authenticated `POST /api/v1/places/nearby` endpoint. With
location permission, the browser rounds coordinates to three decimals before
sending them in the request body. The API sends that center to Geoapify for
a proximity-biased circle search. Covo does not save the center or share it
with the group. Without permission, Discover uses central Hyderabad.

Each request retrieves up to 48 places. The browser mixes categories and shows
eight cards at a time. **Show more places** uses the same response. **Search
wider** expands the radius from 5 to 20 km, or from 30 to 50 km for rides.
Distances are approximate straight-line distances. Empty or failed searches
show the labeled guide fallback.
