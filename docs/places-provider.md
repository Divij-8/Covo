# Places provider decision and storage rules

This note records the provider choice for Milestone 3 and what we verified
about storing provider data. It is not legal advice. Check the current terms
before enabling live data in production.

## Provider choice

The configured provider is **Ola Maps Places API** (`PLACES_PROVIDER=ola_maps`).
It fits an India-first app and has a free monthly call allowance.

The provider sits behind `PlacesProvider`
(`apps/api/app/modules/places/providers/base.py`). Ola-specific paths, query
parameters and response parsing live only in
`apps/api/app/modules/places/providers/ola_maps.py`. Covo's models, APIs and
group data never use Ola field names. A different provider can replace Ola by
adding one adapter and changing `PLACES_PROVIDER`.

## What the Ola Maps terms say (checked 2026-12-24)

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

Until clear written permission arrives, do not change the default storage and
photo-proxy settings. If Ola storage rights remain unclear or are refused, use
a storage-safe provider (for example Geoapify, whose terms allow caching and
storage under OSM terms) by adding an adapter. The group data and APIs do not
change.

## Search integration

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

`OLA_MAPS_API_KEY` is read only by the FastAPI process. It is never sent to the
web container or browser, never placed in `NEXT_PUBLIC_*`, never logged, and
never included in error messages.
