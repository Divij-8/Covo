# From a discovery to a memory

## Try the loop

1. Open Discover and pick a café or a ride. Bookmark it for the active group.
   In Our Places, group members can organize collections and leave notes.
   The heart is private to the current member within that group.
2. Choose **Suggest & vote** to share an idea. Each friend can vote, enter
   two possible times in IST and set a spending limit. Covo counts distinct
   members per exact time and displays the lowest limit. The planner can
   adjust the proposed time or start immediately with **Leave now**.
3. Choose **Make a plan**. Add and reorder stops, assign days for a trip,
   agree on a meeting point and record RSVPs. Editing is collaborative.
   A vote doesn't commit a friend to attending. The person who confirms
   joins automatically. Anyone can record their total paid in whole rupees.
   Equal shares use the number marked Going. No money changes hands.
4. Mark the outing complete. Open Memories to add stories and pictures,
   browse the timeline or see stops with available coordinates. A completed
   outing counts as a group visit for linked saves.
5. In group settings, owners and admins can choose preferred categories
   and a default per-person budget.

## Recommendations and imports

The eight guide entries cover Hyderabad and a ride to Vikarabad. The photographs are credited at `/credits`. Food, café and bowling images represent activities and may show different venues. Pins, durations and costs
are estimates. Check venue details before travelling. Reference pages include
[Roastery](https://roasterycoffee.co.in/banjara-hills-hyderabad/),
[Vikarabad District](https://vikarabad.telangana.gov.in/tourism/),
[Telangana Tourism](https://www.tourism.telangana.gov.in/attractions/golconda-fort)
and [The Game Palacio](https://gamepalacio.com/gaming-zone/bowling-alley/bowling-in-hyderabad-inorbit-mall/).

The browser scores categories using group defaults, saves and past visits.
The three nearest saved examples by category and geographic similarity
contribute according to votes and attendance. Surprise Me samples from these
scores after area, cost and time filters. The itinerary builder selects a
variety of stops within the estimated budget and time. The model runs locally.
No group data goes to an AI service.

A pasted Maps URL can supply a name via its place path or query. Pasting a
reel with its caption extracts a location tag or the first line. A bare
reel or shortened URL needs a name. The source link stays with the plan.
Covo never fetches user-supplied links on the server.

Maps use Leaflet and OpenStreetMap tiles, which require a connection. Ride
estimates use straight-line distances between mapped stops at the chosen
speed. Dashed lines show sequence. Directions open Google Maps in segments
of up to four stops. Confirm the road route and travel time there.

## Persistence and permissions

All paths below are under `/api/v1/groups/{group_id}`. Every handler checks
membership. Unknown or inaccessible groups return 404.

| Path | Methods | Purpose |
| --- | --- | --- |
| `/preferences` | GET, PATCH | Shared defaults, manager writes only |
| `/marks`, `/marks/{place_id}` | GET, PATCH respectively | Group notes, visited status and personal hearts |
| `/outings` | GET, POST | Group board and new ideas or plans |
| `/outings/{id}` | PATCH, DELETE | Revise, confirm, complete or remove |
| `/outings/{id}/me` | PATCH | Change only the caller's responses |
| `/outings/{id}/photos` | POST | Add a photo after completion |
| `/outings/{id}/photos/{photo_id}` | GET, DELETE | Private image access and removal |

Outing edits require a matching revision. PostgreSQL locks the outing row
while merging contributions by user ID. A stale plan edit returns 409.
The creator or a group manager can delete an outing or photo. Group saves
have cascading marks and collection links. Itinerary names remain in group
history if a save is removed. Each photo is re-encoded as JPEG with metadata
stripped and stored in PostgreSQL. Albums allow 40 images each. Migrate to
private object storage before growing beyond small groups.

The app manifest supports installation. The service worker shows an offline
notice if navigation fails and never caches group data. Refreshes run on
focus and at 30-second intervals for the board. Offline editing is unavailable.
