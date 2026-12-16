# Restaurant Grades

Big US cities, ranked by how gross their restaurant inspections were over the last year. Open `index.html` in a browser. It needs no server.

## Update the data

1. `npm run fetch -- --fresh` deletes `raw/` and gets the last 12 months for every city again. It takes about a day, mostly because Phoenix and Mesa are searched one ZIP code at a time. If it stops partway, run `npm run fetch` to pick up where it left off. `npm run fetch -- phoenix` gets one city.
2. In Claude Code, in this folder, say "do score.md". It reads the inspections and writes `data/` and `data.js`.

`raw/` is not in git. It holds a few GB of inspections and cached pages. The cache never expires, which is why an update starts with `--fresh`.

## Cities

- Baltimore: the Baltimore City Health Department public portal and its PDF reports.
- Boston: Analyze Boston open data, with inspector comments.
- Charlotte: the Mecklenburg County public inspection site.
- Chicago: Chicago open data, with inspector comments.
- Columbus: the Columbus Public Health inspection site.
- Detroit: Detroit open data, with the problem descriptions.
- Fresno: the Fresno County public inspection site and its PDF reports.
- Jacksonville, Miami and Tampa: Florida DBPR inspection files, filtered by county. No inspector notes.
- Kansas City: the Kansas City Health Department public inspection site.
- Las Vegas: the Southern Nevada Health District download. No inspector notes.
- Los Angeles: LA County bulk inspection files. No inspector notes. The files end in September 2026.
- Mesa and Phoenix: the Maricopa County public inspection site.
- Milwaukee: the Milwaukee Health Department public inspection site.
- Minneapolis: Minneapolis open data, with inspector comments.
- New York: NYC open data. No inspector notes.
- Oakland: Alameda County open data. No inspector notes. The data ends in July 2026.
- Oklahoma City: the Oklahoma City-County Health Department inspection site and its PDF reports.
- Philadelphia: the Philadelphia public inspection site.
- Sacramento: Sacramento County open data. No inspector notes.
- San Antonio: the city's weekly inspection files and the reports they link to.
- San Diego: San Diego County inspection data. No inspector notes.
- San Francisco: San Francisco open data. No inspector notes, and violations are listed by health code section.
- San Jose: Santa Clara County open data, with inspector comments.
- Seattle: King County open data, filtered to Seattle. No inspector notes.
- Tucson: the Pima County public inspection site.
- Tulsa: the Tulsa Health Department public inspection site.
- Washington: the DC Health public inspection site.

## Left out

- Houston, Dallas and Atlanta: no data after 2024.
- Albuquerque: no history.
- Fort Worth, Indianapolis, Portland, Memphis, Colorado Springs, Virginia Beach and Long Beach: their shared inspection site blocks bots in robots.txt.
- Nashville, Austin, Omaha, El Paso, Bakersfield, Denver and Arlington: blocked, or no notes or violations to read.
- Raleigh: the Wake County map server blocks bots in robots.txt.
- Louisville: the full violation data stops in February 2022. The current file only has failed inspections.

## Tests

`npm test`
