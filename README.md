<div align="center">

<img src="public/pokeball-logo.svg" alt="Pokedex Poké Ball logo" width="140">

# Pokedex

**A Pokedex web application with Express.js and a layered architecture — server-rendered pages and a JSON API backed by PokeAPI.**

![Version](https://img.shields.io/badge/version-1.0.0-blue?style=flat)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-black?style=flat&logo=express&logoColor=white)
![EJS](https://img.shields.io/badge/EJS-3.x-purple?style=flat)
![License MIT](https://img.shields.io/badge/License-MIT-green?style=flat)

</div>

## Contents

- [Contents](#contents)
- [Purpose](#purpose)
- [Goal](#goal)
- [What's in the app](#whats-in-the-app)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Run the project](#run-the-project)
  - [Environment variables](#environment-variables)
- [Connect PokeAPI](#connect-pokeapi)
- [Contributing and Deploy](#contributing-and-deploy)
- [Scripts and Pipeline](#scripts-and-pipeline)
- [Repository layout](#repository-layout)
- [Brand](#brand)
- [More documentation](#more-documentation)

## Purpose

Most "build a Pokedex" tutorials stop at a front-end page calling an API directly from the browser. This project shows the back-end structure behind such an app instead: routing, controllers, services, and a data-access layer, with HTML pages and a JSON API served from the same code.

**Who it's for**

- Beginner web developers learning Node.js and Express (the companion [Beginner's Guide](docs/guide/00-introduction.md) assumes only basic JavaScript, HTML/CSS, and command-line use)
- Learners who want a complete, runnable example of a layered architecture talking to an external API
- Anyone who just wants to browse, search, and filter Pokemon in the browser or over JSON

**What makes it different**

1. **Layered, not page-scripts.** Requests flow Routes → Controllers → Services → Repositories → PokeAPI, so HTTP concerns, business/data-shaping logic, and upstream calls stay in separate files.
2. **One codebase, two surfaces.** The same services back both server-rendered EJS pages for browsers and REST-style JSON endpoints under `/api/*` — no separate front-end build.
3. **Zero setup beyond Node.** No database, accounts, or API keys: data comes live from the public PokeAPI, and every source file is plain ES modules with no bundler or compile step.

## Goal

| Item | Detail |
| --- | --- |
| Stage | v1.0.0 (`package.json`) — the first version of this Pokedex, intended to run locally and not yet published to a repository |
| Goal | A complete local Pokedex: paginated browsing, search, type filters, detail pages, and a JSON API |
| Success signals | Submission pipeline green on every pull request (`.github/workflows/ci.yml`); app boots via `npm run start:ci` |

## What's in the app

- **Browse, Search & Filters:** Paginated Pokemon grid (`/`, `?page=`, `?limit=` up to 24), exact + partial search (`/search?q=`), 18 type filters (`/type/:type`), and 9 region/generation filters (`/gen/:id`, Kanto–Paldea), with native `<datalist>` name autocomplete, grid/list view toggle, and a **Quick View** dialog (`←`/`→` keyboard nav + inline Catch/Favorite/Team/Compare/Cry toggles)
- **Rich Detail Sheets (`/pokemon/:nameOrId`):** Regional/Mega **Varieties** switcher, segmented artwork/3D/sprite/animated/shiny switcher, **Sprite History** across generations, **Where to Catch** wild encounters, **Personal Notes & Tags**, playable cry, game-version flavor picker, tier-colored base stats + **SVG Stat Radar** + BST, emphasized type matchups, evolution chain (with clickable **Evolution Items** `/item/:name`), **Full Learnset Tabs** (`Level-Up` / `TM-HM` / `Egg` / `Tutor`), clickable **Growth Rate** (`/exp`), and clickable **Abilities** (`/ability/:name`), **Moves** (`/move/:name`), **Colors** (`/color/:name`), **Habitats** (`/habitat/:name`), and **Egg Groups** (`/egg/:name`)
- **Directories:** **Move Dex** (`/moves`), **Ability Dex** (`/abilities`), **Item Dex** (`/items`), **Berry Dex** (`/berries`), and **Region Locations** (`/locations`) with inline wild encounter tables
- **Type Lab (`/types`):** Interactive 18×18 battle matrix with crosshair highlight, 1–2 type Defense Calculator, and 1–4 move Offensive Coverage analyzer
- **Team Builder (`/team`):** 6 visual squad slots synced to `localStorage`, **Theme Draft** (Mono-Type / Mono-Region / Mono-Color / Little Cup), **Showdown Import/Export**, Avg BST/Speed KPIs, defensive weaknesses/resistances, STAB offensive coverage, and shareable `?names=` URLs (`navigator.share` + clipboard fallback)
- **Trainer Card (`/trainer`):** Unified dashboard with editable Trainer Name, **Shareable Trainer Card PNG Export**, caught progress, favorites, team, notes, shiny log, Battle W/L, Nuzlocke runs, tier list, and game streaks with milestone badges and validated JSON export/import/reset
- **Play & Tools:** **3v3 Mini Battle & Gym Leaders** (`/battle`), **3×3 Pokemon Grid** (`/grid`), **Cry Soundboard & 10-Cry Marathon** (`/cries`), **Starter Personality Quiz** (`/starter`), **Booster Packs** (`/packs`), **Pokedle** daily puzzle + emoji share (`/pokedle`), **Speed Tier Comparator** (`/speed`), **Nature & IV/EV Stat Lab** with Showdown export (`/natures`), **Growth Rate & EXP Curves** (`/exp`), **Catch Rate Calculator** (`/catch`), **Damage Calculator** (`/calc`), **Breeding Checker** (`/breed`), **Tier List Maker** with PNG export (`/tierlist`), **Multi-Run Nuzlocke Tracker** with gym level caps (`/nuzlocke`), **Shiny Hunt Counter** (`/hunt`), **Safari Zone** (`/safari`), **Stat Duel + 60s Blitz** (`/duel`), **Quiz / Cry / Type Quiz** (`/quiz`), and proportional **Size Lineup** (`/size`)
- **Platform UX:** Global **Jump Palette** (`Ctrl+K` / `⌘K`), `/` search focus, automatic + toggleable **Dark Mode**, cross-document **View Transitions**, **Print styles**, and installable **PWA** (`manifest.webmanifest` + offline `sw.js`)
- **JSON API:** `/api/species-count`, `/api/pokemon`, `/api/pokemon/names`, `/api/pokemon/search`, `/api/pokemon/team-analysis`, `/api/pokemon/:nameOrId`, `/api/types`, `/api/type-chart`, `/api/types/:type`, `/api/generations`, `/api/generations/:id`, `/api/ability/:name`, `/api/move/:name`, `/api/color/:name`, `/api/habitat/:name`, `/api/egg/:name`
- **Hardening & Caching:** Input validation on pagination and slug params (→ 400), bounded in-memory TTL cache (10m positive / 60s negative 404s) in `pokemonRepository.js`, HTTP `Cache-Control` headers on static assets, and 503 upstream error handling

## How it works

The browser requests a page or calls the JSON API; Express routes it to a controller that validates pagination and slugs, a service layer shapes PokeAPI data into display-ready view models (list cards skip species lookups they don't render), and a repository layer makes HTTP calls with a 5-second timeout and an in-memory TTL cache. Responses are server-rendered EJS HTML or JSON — there is no database or API key; PokeAPI is the only data source.

```mermaid
flowchart LR
    Browser["Browser"] -->|"GET /, /search, /type/:type, /pokemon/:nameOrId"| Express["Express server<br/>src/app.js"]
    Browser -->|"/api/* GET requests"| Express
    Express --> Controllers["Controllers<br/>validate + paginate"]
    Controllers --> Services["Services<br/>format names, units,<br/>stats, pagination"]
    Services --> Repository["Repository<br/>axios, 5s timeout"]
    Repository -->|"HTTPS"| PokeAPI["PokeAPI<br/>pokeapi.co/api/v2"]
    Controllers --> Views["EJS views + JSON"]
    Views --> Browser
    Express -->|"static files"| CSS["public/css/style.css"]
    CSS --> Browser
```

## Requirements

**Local runtime**

| Requirement | Version / notes |
| --- | --- |
| Node.js | 18 or higher (`docs/guide/00-introduction.md`); CI runs Node 20 |
| npm | Bundled with Node; versions pinned by `package-lock.json` |
| Git | Only needed to clone the repository |
| Browser | Any modern browser (pages are server-rendered HTML) |

**Deploy / full-feature**

| Requirement | Notes |
| --- | --- |
| A Node host | Runs `node src/app.js` (ES modules, no build step) |
| Outbound HTTPS | The server calls PokeAPI at request time |
| Database / auth | None — no database, accounts, or API keys anywhere in the stack |
| Environment | All variables have working defaults in `src/config/index.js`; `.env` is optional |

**Main packages** (from `package.json`)

| Package | Version | Purpose |
| --- | --- | --- |
| express | ^4.18.2 | HTTP server, routing, static files |
| ejs | ^3.1.9 | Server-side page templates |
| axios | ^1.6.2 | PokeAPI HTTP client |
| dotenv | ^16.3.1 | Loads `.env` configuration |
| jest + supertest (dev) | ^29.7.0 / ^6.3.3 | Unit and HTTP-endpoint tests |
| eslint + prettier (dev) | ^9.17.0 / ^3.7.4 | Linting and formatting |

## Run the project

```bash
# from a clone of this repository
npm install
cp .env.example .env      # optional — defaults work without it (Windows: copy .env.example .env)
npm run dev               # nodemon, auto-restarts on changes
```

Then open <http://localhost:3000> (or your `PORT`).

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with nodemon auto-restart (development) |
| `npm start` | Start the server (`node src/app.js`) |
| `npm test` | Jest with coverage and open-handle detection |
| `npm run test:ci` | Jest in CI mode |
| `npm run lint` / `lint:fix` | ESLint over `src/` and `tests/` |
| `npm run format` / `format:check` | Prettier write / check |
| `npm run ci` | Lint + format check + CI tests |
| `npm run precommit` | Lint + format check |
| `npm run start:ci` | Boot check used by CI (5s timeout) |

Check it works without a browser:

```bash
curl http://localhost:3000/api/pokemon
curl http://localhost:3000/api/pokemon/pikachu
curl "http://localhost:3000/api/pokemon/search?q=char"
curl http://localhost:3000/api/types
```

### Environment variables

| Name | Default | Where to get it |
| --- | --- | --- |
| `PORT` | `3000` | Any free port; set by you/host in `.env` |
| `NODE_ENV` | `development` | `development` locally, `test` for Jest, `production` when deployed |
| `POKEAPI_BASE_URL` | `https://pokeapi.co/api/v2` | Public PokeAPI — no key or sign-up needed (see below) |
| `DEFAULT_PAGE_LIMIT` | `12` | Your choice, 1–24 (see `.env.example`) |
| `MAX_SEARCH_LIMIT` | `10000` | How many names a partial search scans; raise if the dex outgrows it |

Values are parsed and range-checked at startup in `src/config/index.js`; invalid values fall back to defaults.

## Connect PokeAPI

1. **Nothing to sign up for.** PokeAPI is public and keyless; the app works as soon as it can reach `https://pokeapi.co/api/v2` over HTTPS.
2. **Default endpoint** is set in `src/config/index.js` and mirrored in `.env.example` (`POKEAPI_BASE_URL`).
3. **Optional override:** point `POKEAPI_BASE_URL` in `.env` at a self-hosted mirror with the same `/pokemon`, `/pokemon-species`, and `/type` routes.
4. **No database, no migrations.** There is no schema to create or seed — repository data is fetched live per request.

## Contributing and Deploy

```mermaid
flowchart LR
    Feature["feature branch"] -->|"open pull request"| PR["Pull request"]
    PR --> Lint["CI: Lint"] --> Format["CI: Format check"] --> Test["CI: Tests"] --> Build["CI: Build check"]
    Build -->|"all green"| Main["main"]
    Main -->|"npm start"| Local["Local run (localhost:3000)"]
```

1. Fork/clone the repository and install dependencies with `npm install`.
2. Create a feature branch and make your change inside the existing layers (`src/routes` → `src/controllers` → `src/services` → `src/repositories`; views in `src/views`).
3. Run the checks locally: `npm run ci` (lint, format check, tests).
4. Commit following the format in the [guide](docs/guide/00-introduction.md#commit-message-format) (`<type>: <description>`), then open a pull request — CI runs automatically.
5. **Deploy:** none — this app is intended to run locally only, and there is no deploy workflow or host config in this repo. Start it locally with `npm run dev` (development) or `npm start`; see [Running the App](docs/guide/11-running-the-app.md) for startup details.

## Scripts and Pipeline

Setup mirrors CI exactly: `npm ci` installs from `package-lock.json`.

| Stage | Workflow job | Command | Gate |
| --- | --- | --- | --- |
| 1 | Lint | `npm run lint` | — |
| 2 | Format Check | `npm run format:check` | after Lint |
| 3 | Test | `npm run test:ci` (`NODE_ENV=test`) | after Format |
| 4 | Build Check | `npm run start:ci` (`NODE_ENV=production`) | after Test |

Defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ("Project Submission Pipeline"), triggered on pull requests, Node 20 on Ubuntu; the test job uploads the coverage report as a 7-day artifact.

## Repository layout

```
.
├── .github/workflows/ci.yml   # PR pipeline: lint → format → test → build
├── docs/guide/                # 12-part beginner's guide (00–11)
├── public/
│   ├── css/style.css          # field-manual theme, dark mode, print styles, view transitions
│   ├── favicon.svg            # Poké Ball favicon
│   ├── manifest.webmanifest   # installable PWA manifest
│   ├── sw.js                  # offline service worker
│   ├── js/                    # app, gameMath, type-chart, team, trainer, battle, pokedle, hunt, calc, safari, duel, size
│   └── pokeball-logo.svg      # Poké Ball logo (README hero)
├── src/
│   ├── app.js                 # Express app, cached static files, error handlers
│   ├── config/index.js        # .env parsing with defaults + range checks
│   ├── controllers/           # view (EJS) and API (JSON) handlers + validation
│   ├── repositories/          # axios calls to PokeAPI (5s timeout + TTL cache)
│   ├── routes/                # view + /api/* routes
│   ├── services/              # formatting, pagination, species & lookup enrichment
│   └── views/                 # EJS templates + shared header partial
├── tests/                     # api, service, repository, and client-logic suites (Jest)
├── .env.example               # copy to .env (optional)
├── LICENSE                    # MIT
└── package.json               # scripts + dependencies
```

## Brand

Palette and tokens live in `:root` in [`public/css/style.css`](public/css/style.css). Logo: [`public/pokeball-logo.svg`](public/pokeball-logo.svg) (shown in the hero above); favicon: [`public/favicon.svg`](public/favicon.svg). The Pokéball on the error page is pure CSS.

| Swatch | Hex | Token / use |
| --- | --- | --- |
| Pokedex red | `#cc0022` | `--pokedex-red` — header, primary buttons |
| Dark red | `#8f0018` | `--pokedex-dark-red` — depth shadow, hover states |
| Cream | `#f5f1e8` | `--pokedex-cream` — light-mode surface (`#16181f` in dark mode) |
| Ink | `#18181b` | `--ink` — borders, offset shadows, body text (`#f3f4f6` in dark mode) |

Type colours (fire, water, grass, …) are data encoding, defined as `--type-*` variables in the same `:root` block. Fonts: **Press Start 2P** for the logo, **Space Grotesk** for UI copy, and **JetBrains Mono** for tabular numbers (`src/views/partials/header.ejs`).

## More documentation

| Doc | Description |
| --- | --- |
| [00 — Introduction](docs/guide/00-introduction.md) | What you're building, prerequisites, commit format |
| [01 — Project Setup](docs/guide/01-project-setup.md) | Fork, clone, install |
| [02 — Understanding Architecture](docs/guide/02-understanding-architecture.md) | The layered pattern, request lifecycle |
| [03 — Configuration](docs/guide/03-configuration.md) | Environment variables and config |
| [04 — Building the Repository](docs/guide/04-building-the-repository.md) | Data-access layer for PokeAPI |
| [05 — Building the Service](docs/guide/05-building-the-service.md) | Business logic and data transformation |
| [06 — Building the Controller](docs/guide/06-building-the-controller.md) | HTTP handlers |
| [07 — Building the Routes](docs/guide/07-building-the-routes.md) | URL routing |
| [08 — Building the Views](docs/guide/08-building-the-views.md) | EJS templates |
| [09 — Styling](docs/guide/09-styling.md) | CSS |
| [10 — Testing](docs/guide/10-testing.md) | Jest test suite |
| [11 — Running the App](docs/guide/11-running-the-app.md) | Start commands and endpoint checks |
| [`LICENSE`](LICENSE) | MIT License |

<p align="center">Built with Node.js, Express, and EJS · Data from <a href="https://pokeapi.co/">PokeAPI</a> · MIT Licensed</p>
