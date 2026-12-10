<!-- coderabbit-ai-generated:v1 -->

# KoiLloyds [by John Larkas]

A phonological atlas inspired by [PHOIBLE](https://phoible.org/). Browse language inventories, explore International Phonetic Alphabet (IPA) segments and their distinctive features, and find which inventories record a given sound.

## Run from source

Use Node.js 24 or later and Python 3.9 or later. The app has no package dependencies, and the build uses the bundled data, so it needs no credentials or network access.

```sh
npm run build
npm start
```

Open http://localhost:3000. The server listens on `0.0.0.0` by default; set `HOST` or `PORT` to change the bind address or port. The release archive includes a built SQLite database: extract it and run `npm start` with Node.js 24 or later. Python is only needed to build the database from source.

To run the tests and regenerate the database, use `npm test`.

## Run in Docker

```sh
docker build -t koilloyds .
docker run --rm -p 3000:3000 koilloyds
```

The container generates the SQLite snapshot at build time and serves the app as a nonroot user.

## API

All endpoints are read only. List responses contain `items`, `total`, `page`, and `limit`. Pages start at 1, and the maximum limit is 60. Use percent encoding for IPA symbols and for the plus signs in segment IDs.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Service and database readiness |
| `GET /api/meta` | Dataset totals, source codes, and featured inventories |
| `GET /api/inventories` | Search by `q` (language, variety, or code); filter by `source` or `segment` ID; sort by `language`, `largest`, or `smallest` |
| `GET /api/inventories/:id` | Inventory details and observations, including allophones and whether a sound is marginal if the source records it |
| `GET /api/segments` | Search by `q` (IPA text) and filter by `class` (`consonant`, `vowel`, or `tone`) |
| `GET /api/segments/:id` | Segment features and a sample of inventories that record the segment |

## Data and attribution

The database is adapted from **Moran, Steven & McCloy, Daniel (eds.). 2019. PHOIBLE 2.0.** Jena: Max Planck Institute for the Science of Human History. [DOI: 10.5281/zenodo.2626687](https://doi.org/10.5281/zenodo.2626687). The original PHOIBLE data and the SQLite adaptation are available under [Creative Commons Attribution-ShareAlike 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/).

The build imports the [pinned release CSV](https://github.com/phoible/dev/blob/862bec9af5db42e3c9ceedeaa378bf4c6fa0ec8b/data/phoible.csv), checks the checksum and database integrity, normalizes missing fields to null, and derives counts. Counts refer to distinct records as labeled: 3,020 inventories, 3,175 segment IDs, and 2,099 distinct nonmissing ISO codes. When citing an inventory, follow the link on its detail page for the original source.

Inter and Space Grotesk are provided under the SIL Open Font License. Their notices are in `public/assets/`.
