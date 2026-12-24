# Partners in Crime

A two-player map for dates, memories, and the long way home. You and one partner share a dark neon city, pin missions on it, and keep a game-style status file: level, wanted stars, and a heat streak.

This is an original interface. It does not use names, logos, fonts, or artwork from any existing crime game.

## Demo Mode

With no Supabase keys, the app runs entirely in the browser.

```bash
npm install
npm run dev
```

Open the app and choose **Enter the demo city**. That loads a sample crew in Lisbon:

| | |
| --- | --- |
| You | Rook (`rook@demo.partners`) |
| Partner | Velvet (`velvet@demo.partners`) |
| Password | `open-city` |
| Invite code | `NEON7X` |

Velvet’s pin moves on a loop. Swap headsets in Settings to read the secret mission she planted. Location sharing for the sample pins is already on, and it is labeled as sample data. **Use this device** asks before replacing that pin with GPS. **Go Dark** hides your pin from your partner immediately. Nothing is sent until you opt in.

Demo Mode keeps the crew in `localStorage` on this device, including secret mission text. That is fine for a prototype and is not a privacy boundary. Live mode hides those fields with Row Level Security.

## Scripts

```bash
npm run dev        # local app
npm test           # XP, wanted level, heat, achievements, distance
npm run typecheck
npm run build      # app + service worker
npm run preview
```

## Environment

Copy `.env.example` to `.env.local` only on your own machine when you want live auth.

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_ANON_KEY` | Publishable anon key |

Leave both empty for Demo Mode. The anon key is meant for the browser; the policies in `supabase/migrations` decide who can read a row. Do not put the service-role key in the client, in `.env`, or in the repo.

## Supabase

1. Create a project and turn off “Confirm email” if you want the seeded accounts to sign in immediately.
2. Run `supabase/migrations/001_init.sql` in the SQL editor.
3. Run `supabase/migrations/002_storage.sql` if you want mission photos.
4. Run `supabase/seed.sql` for the same Lisbon crew as Demo Mode.
5. In Database → Replication, confirm `missions`, `locations`, `crews`, `crew_members`, and `achievements` are in the `supabase_realtime` publication. The migration adds them when that publication exists.
6. Put the URL and anon key in `.env.local` and restart `npm run dev`.

The client treats realtime events as a nudge to refetch. Pins are drawn from a `SELECT` (or `mission_feed()`), so a partner who is dark or has not opted in does not come back in the result.

## How the status file is scored

- **Level.** XP to reach level n (n > 1) is `50 * (n - 1) * n`. Level 2 is 100 XP, level 3 is 300, level 4 is 600. Completed missions add their reward once. The SQL function `level_from_xp` uses the same curve.
- **Wanted level.** Missions completed in the last 7 days: 0 → 1 star, 1 → 2, 2 → 3, 3 → 4, 4 or more → 5.
- **Heat.** Consecutive weeks, Monday-start in your timezone, with at least one completed mission. The current week can still be open without breaking the streak.
- **Distance together.** Meters you move while within 500 m of your partner. Jitter under 5 m and jumps over 2 km are ignored.
- **Places.** Completed missions, grouped to about a city block (3 decimal degrees).
- **Bucket list.** A planned pin stays locked until both of you are within 100 m, or someone checks in.
- **Secrets.** The other player gets a `???` pin. Title, description, photo, time, and XP stay hidden until the creator blows the cover.

Badges include First Heist, Midnight Run (completed after 11pm local, through 3:59am), and Globe Trotters (10 places), plus a few more on the status screen.

## Map

The map has an original night-time urban atlas and a daylight theme, using Esri’s World Dark Gray / World Light Gray base and reference layers. No game assets are used. In the city dossier you can search visible mission details, filter by category/status, select a pin, fit the visible crew and missions, zoom, or center on your own available pin. **Pick our next date** suggests the nearest non-secret planned mission in the current results (or the next scheduled one if no position is available).

Choose **Drop pin**, then tap the map or use its center to open a mission draft. Browsing the map alone no longer creates drafts. From a revealed mission you can set a local waypoint; the dashed line and distance are straight-line estimates, not road navigation. No selected destination or route is sent to a routing provider. A hidden partner is never used for a waypoint.

On phones the mission board opens from **Pins**, keeping the map visible by default. Map appearance is remembered locally. Lock-state filters do not search the hidden category or content of secret missions.

The browser requests tiles for the displayed area from Esri whether or not location sharing is on. Exact GPS coordinates are published to the app's backend only when sharing has been enabled; in Demo Mode they remain on this device. If tiles are temporarily unavailable, your mission and crew pins are still interactive.

## Project layout

```
src/lib/game.ts          status rules and tests
src/lib/geo.ts           distance, together-steps, demo orbit
src/lib/demoDb.ts        local crew, including the location gate
src/lib/liveApi.ts       Supabase auth, refetch, realtime hint
src/store/useAppStore.ts UI state
src/components           map, missions, status, settings
supabase/migrations      schema, RLS, storage
supabase/seed.sql        sample couple
```

The production build registers a service worker (manifest + Workbox) and caches map tiles. Dev does not, so you are not stuck on a stale bundle while iterating.

## What is mocked

Demo Mode mocks auth, the database, and the partner’s movement. Photos in Demo Mode are compressed data URLs on this device. Live mode uploads them to a private Storage bucket when `002_storage.sql` has been applied. Achievements in live mode are written by the signed-in client after a refetch; XP is awarded by a database trigger so a double tap cannot add it twice.
