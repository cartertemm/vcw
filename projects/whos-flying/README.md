# Who's Flying?

A live page that estimates how many people are in the air right now, where they are going, and which planes are above you.

## What it shows

- People in the air, and a place with fewer people than that.
- Top destinations and origins.
- Landing soon: people who land in the next 30 minutes.
- Asleep in the air: people flying from places where it is now between midnight and 5 AM.
- Random traveler: one random person in the air.
- Incidents right now: planes sending an emergency code (7700, 7600, 7500).
- Special flights: drones that lost their link (7400), firefighting planes (1255), and search and rescue flights (1277) over the US and Canada.
- Above you: planes within 50 km of you. Your location stays in your browser.

## How the estimate works

Each airliner's seat count comes from a table of typical seats per model in `public/seats.js`. Each plane counts as 80% full. Cargo airlines and planes of unknown type count as zero. Routes come from published schedules, so some are missing or wrong. The page drops a route when the plane is far off its path.

## How it works

A Cloudflare Worker serves the files in `public/` and one route, `/api/planes`. That route goes to a single Durable Object, which asks OpenSky for every plane at most once every 90 seconds. When nobody visits, it makes no calls. The browser does all the math with the functions in `public/stats.js`.

## Data sources

- Live positions: [OpenSky Network](https://opensky-network.org/).
- Routes, airports, airlines, and countries: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data) (CC0).
- Plane types: the [Mictronics aircraft database](https://www.mictronics.de/), through [tar1090-db](https://github.com/wiedehopf/tar1090-db).
- Populations: US Census Bureau, Vintage 2025 population estimates.

## Deploy

1. Make a free account at [OpenSky Network](https://opensky-network.org/) and create an API client. Note its client ID and secret.
2. From this folder, store the secrets:

   ```
   npx wrangler secret put OPENSKY_CLIENT_ID
   npx wrangler secret put OPENSKY_CLIENT_SECRET
   ```

3. Deploy:

   ```
   npx wrangler deploy
   ```

To run it locally, use `npx wrangler dev`. Without a `.dev.vars` file it calls OpenSky without an account, which allows about 100 calls per day. To use your account locally, create `.dev.vars` with `OPENSKY_CLIENT_ID=...` and `OPENSKY_CLIENT_SECRET=...`. Git ignores this file.

## Refresh the data

Run this about once a month, and always after airlines change schedules in late March and late October:

```
node build-data.js
```

It rewrites the files in `public/data/`. Commit them, then deploy again. If you skip a refresh, the page still works, but more flights show as having an unknown route.

## Tests

```
node --test
```
