<div align="center">
  <a href="https://covo-hyd.vercel.app/"><img src="apps/web/public/covo-192.png" width="76" alt="Covo logo"></a>
  <h1>Covo</h1>
  <strong>Your people. Your places. Your plans.</strong>
  <p>Discover Hyderabad together, make plans in a private group, and keep the memories.</p>
  <p>
    <a href="https://covo-hyd.vercel.app/"><strong>Open Covo ↗</strong></a>
    &nbsp; · &nbsp; <a href="#a-weekend-in-covo">Take the tour</a>
    &nbsp; · &nbsp; <a href="#run-locally">Run locally</a>
    &nbsp; · &nbsp; <a href="docs/development.md">Developer guide</a>
  </p>
  <a href="https://covo-hyd.vercel.app/"><img src="docs/previews/discover-desktop.jpg" width="100%" alt="Covo Discover with a view of Charminar, Hyderabad search, and ideas for food, rides and activities"></a>
</div>

## A weekend in Covo

Someone suggests an Old City food walk. One friend wants to stop for Irani chai, another can only make it after five, and nobody remembers who saved the café. Covo keeps the shortlist, the vote, and the final route together.

| **01 · Discover** | **02 · Make a plan** | **03 · Remember** |
| :--- | :--- | :--- |
| [![Discover Charminar on mobile](docs/previews/discover-mobile.jpg)](docs/previews/discover-mobile.jpg) | [![Coffee by the lake with stops, time and budget](docs/previews/outings.jpg)](docs/previews/outings.jpg) | [![A completed Old City food walk in the group timeline](docs/previews/memories.jpg)](docs/previews/memories.jpg) |
| Browse the guide, explore the map, and save a shortlist with friends. | Compare votes, times, and budgets. Confirm the stops and see who’s going. | Add photos and stories to the group album. Revisit the day on a map. |

*Screenshots use a demo group. [Photography credits and licenses](https://covo-hyd.vercel.app/credits)*

### Start a group

1. [Create your account](https://covo-hyd.vercel.app/sign-up) and give your group a name.
2. Tap **Invite friends** → **Share on WhatsApp**. One member link works for the whole chat.
3. Save a place and choose **Suggest & vote**. Once you agree on a time, select **Make a plan**.

Anyone with a member link can join until it expires or you revoke it in **Group settings**. The default is seven days. Admin links work once.

## How it works

[![Covo checks](https://github.com/Divij-8/Covo/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Divij-8/Covo/actions/workflows/checks.yml)

| Layer | Technology | What it handles |
| :--- | :--- | :--- |
| [Web app](apps/web) | Next.js · TypeScript · Tailwind CSS · Leaflet | Responsive discovery, maps, shared collections, and outing timelines |
| [API](apps/api) | FastAPI · SQLAlchemy · Alembic | Membership checks, invitations, votes, RSVPs, and expense splits |
| [Identity and data](docs/architecture.md) | Supabase Auth · PostgreSQL | Signed sessions and private group records |
| [Discovery](docs/places-provider.md) | Hyderabad guide · Optional Ola Maps Places APIs | Local recommendations, autocomplete, text search, and place details |
| [Delivery](docs/development.md#production) | Vercel · Docker Compose · GitHub Actions | Separate web and API deployments, local development, and automated checks |

**Why separate votes from RSVPs?** A friend can like an idea without committing to the date. Covo uses the people marked *Going* when calculating equal shares. It records contributions in rupees and never moves money.

**How do group links stay private?** The server checks membership for each group request. It stores only a hash of each invitation token and checks expiry and revocation in the same transaction that adds a member. [Read the invitation design](docs/development.md#invitation-security-model).

## Run locally

Try the isolated demo with Docker Compose. It uses local accounts and sample places, so you can explore without Supabase or an Ola Maps key.

```bash
git clone https://github.com/Divij-8/Covo.git
cd Covo
docker compose -p covo-demo --env-file /dev/null -f docker-compose.yml -f compose.demo.yaml up -d --build
```

Open [localhost:3100](http://localhost:3100/sign-in) and choose **Enter demo workspace**. To try an invitation, open a private browser window and use another demo identity. Keep demo mode local.

For real sign-in, follow the [Docker setup](docs/development.md#quick-start-with-docker-compose) and [Supabase guide](docs/supabase-auth.md).

---

<div align="center">
  <a href="docs/product-vision.md">Product vision</a> ·
  <a href="docs/adventures.md">Outing guide</a> ·
  <a href="docs/development.md#api-endpoints">API reference</a> ·
  <a href="docs/development.md#tests-and-checks">Testing</a>
  <p><strong><a href="https://covo-hyd.vercel.app/">Plan your next outing ↗</a></strong></p>
</div>
