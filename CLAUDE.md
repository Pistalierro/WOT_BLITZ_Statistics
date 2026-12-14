# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Blitz Statistics — pet-project for World of Tanks Blitz statistics. Angular 18 (standalone components, signals) + Firebase (Firestore, Auth, Hosting) + Cloud Functions. Data is sourced from the public WoT Blitz API (`api.wotblitz.eu`) and BlitzStars.

## Commands

```bash
npm run start   # ng serve, local dev
npm run build   # production build -> dist/blitz-statistics
npm run watch   # dev build with --watch
npm run test    # ng test (karma/jasmine) — most components/services are scaffolded with skipTests, so real test coverage is minimal/sparse
```

Cloud Functions live in `functions/` and are a separate npm workspace:

```bash
npm --prefix functions run build    # tsc
npm --prefix functions run deploy   # firebase deploy --only functions
npm --prefix functions run serve    # local emulator
```

No lint script is configured in `package.json`.

## Architecture

### Data layer: 3-tier cache cascade

Almost all remote data (clans, tanks, WN8 expected values) flows through `SyncService` (`src/app/shared/services/data/sync.service.ts`), which cascades reads/writes across three tiers, in order:

1. **IndexedDB** (Dexie, `src/app/shared/services/data/indexed-db.service.ts`) — fastest, checked first. Stores: `clans`, `tanks`, `jsonData`, `wn8_approx`.
2. **Firestore** (`src/app/shared/services/data/firestore-storage.service.ts`) — synced copy, source of truth across devices/sessions. Requires an authenticated Firebase user to write (`saveDataToFirestore` no-ops otherwise). Large arrays (>9000 items) are automatically chunked into a `chunks` subcollection.
3. **WoT Blitz API** — last resort, only called via an optional `fetchApiFn` passed into `SyncService.getDataFromAllStorages()`. Whatever comes back from the API is written back into both IndexedDB and Firestore.

`getDataFromAllStorages(store, key, fetchApiFn?, isFreshNeeded?, maxAgeHours?)` is the read entrypoint every feature service calls. `isFreshNeeded` + `maxAgeHours` control whether stale IndexedDB/Firestore data is accepted as-is or skipped in favor of the next tier. When modifying caching behavior, keep this cascade intact — feature services (`ClanService`, `TanksDataService`, `WN8Service`) assume it.

### WN8 calculation

`WN8Service` (`src/app/services/wn8.service.ts`) computes WN8 from per-tank battle stats against "expected" values loaded from Firestore doc `jsonData/latest`. That expected-values document is populated server-side by a Cloud Function in `functions/src/index.ts` — it is not computed client-side and not derived from anything else in this repo. If the WN8 numbers look wrong, check the Cloud Function output before touching `WN8Service`.

### Clans data pipeline (manual, infrequent)

Clan data updates are heavy (iterates every clan member through the API) and are triggered manually, not on a schedule. The chain lives in `ClanService`/`ClanDataService`/`ClanUtilsService` (`src/app/services/clan/`):

1. `getAllClansData()` → fetches all clans, saves `allClansData` + `largeClansIds` (members_count >= 20).
2. `getTopClansIds()` → scores/filters candidates by avgDamage then winRate, saves `topClansIds` + `topClansDetails`.
3. `getTopClansDetails()` → hydrates full details for the top list (cache-first via `SyncService`, `maxAgeHours=6`).

To run this via the UI, temporarily uncomment the trigger buttons in `clan-list.component.html`, run the steps against `/clans` in order, then re-comment the buttons. Do not change `delay`/`batchSize` in the clan services without a reason — they exist to stay under WoT API rate limits. See `README.md` for the full manual runbook.

### Tank list updates (manual)

`public/assets/tankList.json` is a static asset merged from BlitzStars data via `scripts/merge-tank-lists.mjs`. `TanksDataService.hasTankListChanged()` diffs cached vs. file tank lists on `name`/`nation`/`tier`/`type`/`images.normal`/`images.preview` and auto-refreshes the IndexedDB/Firestore cache when the static file changes — no manual cache clear needed after updating the JSON. Full update steps are in `README.md`.

### Routing & components

Standalone components, all feature routes lazy-loaded via `loadComponent()` in `src/app/app.routes.ts`. Structure:

- `src/app/components/features/` — route-level feature components (home, player, clans, session, auth, about).
- `src/app/components/layouts/` — header/footer shells.
- `src/app/resolvers/` — route resolvers (`clan.resolver.ts`, `tank.resolver.ts`) that pre-fetch data before navigation.
- `src/app/guards/auth.guard.ts` — gates `/session`; blocks on Firebase auth state resolving, then opens a login dialog (`AuthComponent` via `MatDialog`) if the user isn't signed in.

State is held in injectable services using Angular signals (`signal()`), not NgRx or a similar store — e.g. `ClanService.topClansDetails`, `SessionStateService.sessionStats`. Session tracking (`src/app/services/session/`) is split into `session-state` (signals), `session-actions` (start/stop), `session-monitoring` (live delta polling), and `session-utils`.

### Firebase config

Firebase project config and the WoT Blitz `apiConfig` (baseUrl + applicationId) are defined directly in `src/app/app.config.ts`, not environment files — there's no `src/environments/` split. Both are public client-side identifiers, not secrets.

### Deployment

Push to `master` triggers `.github/workflows/*` → `npm ci && npm run build` → Firebase Hosting deploy (`dist/blitz-statistics/browser`). PRs get a preview channel deploy via the same workflow pattern. Cloud Functions deploy separately and are not part of the hosting CI — deploy them manually with `npm --prefix functions run deploy`.
