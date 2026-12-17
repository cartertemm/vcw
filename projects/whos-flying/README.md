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

A small Node server (`server.js`, no packages) serves the files in `public/` and one route, `/api/planes`. That route asks OpenSky for every plane at most once every 90 seconds and keeps the result in memory. When nobody visits, it makes no calls. When it starts, the server also downloads the full plane database from tar1090-db, so it can name every plane, including small private ones. For private planes it also shows the registered owner, from public aircraft registries. This includes planes enrolled in the FAA's privacy programs (LADD and PIA), whose owners asked not to be tracked publicly. For PIA planes the owner may be wrong, because they broadcast a temporary address. The browser does all the math with the functions in `public/stats.js`.

Published schedules miss some routes. To fill the gaps, the server downloads OpenSky's list of yesterday's flights once a day at 06:00 UTC, in 12 requests. Airlines fly most flight numbers on the same route every day, so when a live flight has no route in the schedule data, the server adds the route that flight flew yesterday. The list is saved in `cache/` (or the folder in the `DATA_DIR` environment variable), so a restart does not download it again. This needs an OpenSky account. It uses about 360 of the account's 4,000 daily flight credits.

OpenSky does not accept connections from Cloudflare Workers, so run this on a server that can reach `opensky-network.org`.

## Data sources

- Live positions: [OpenSky Network](https://opensky-network.org/).
- Routes, airports, airlines, and countries: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data) (CC0).
- Operator names for flight codes: the FAA's list of three-letter designators ([JO 7340.2, chapter 3](https://www.faa.gov/air_traffic/publications/atpubs/cnt_html/chap3_section_3.html)). Airlines that fly scheduled routes keep their brand name from the standing data.
- Plane types: the [Mictronics aircraft database](https://www.mictronics.de/), through [tar1090-db](https://github.com/wiedehopf/tar1090-db).
- Populations: US Census Bureau, Vintage 2025 population estimates.

## Run it

You need Node 22.9 or newer.

1. Make a free account at [OpenSky Network](https://opensky-network.org/) and create an API client.
2. In this folder, copy `.env.example` to `.env`, then put your client ID and secret in `.env`. Git ignores `.env`.

   ```
   cp .env.example .env
   ```

3. Start the server:

   ```
   npm start
   ```

The server listens on `http://127.0.0.1:8126`. Set `PORT` in `.env` to change the port. To make it public, point your web server (such as nginx or Caddy) at that address.

Without a `.env` file the server calls OpenSky without an account, which allows about 100 calls per day.

## Refresh the data

Run this about once a month, and always after airlines change schedules in late March and late October:

```
node build-data.js
```

It rewrites the files in `public/data/`. Commit them, then restart the server. If you skip a refresh, the page still works, but more flights show as having an unknown route.

## Tests

```
node --test
```
