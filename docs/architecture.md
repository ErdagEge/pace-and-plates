# Architecture

For whoever writes code here. The [brief](../PACE_AND_PLATES.md) says what to build and the [plan](plan.md) says in which order. This file covers Phase 1. Extend it when a later phase starts, and build only the current phase's schema.

## Shape

One Next.js app on Vercel, with Supabase for database, auth and storage. The device's IndexedDB is what screens read and write. The server is the synced copy.

```
Screen ── reads ──> IndexedDB, one database per account
   │                   ▲                     │
   └── writes ─────────┘                     │ push_operations(ops)
       row + queued operation                ▼
       in one transaction          Supabase Postgres, row-level security
                       ▲                     │
                       └── pull_changes(since revision)
```

Server routes exist only for things that need a secret, such as OpenAI in Phase 5.

## Rules that always hold

1. **Signed-in screens are static client pages.** No private data in server-rendered HTML or in the service worker cache. Client-side route guards are a convenience. Row-level security is the protection.
2. **"Saved" means committed to IndexedDB.** The changed rows and their queued operation go in the same transaction.
3. **The device creates IDs.** Rows and operations get UUIDs before they are sent, so a retry cannot create a second one.
4. **Child rows prove their owner.** Every user table has `user_id`, and child tables reference their parent by `(parent_id, user_id)`. With a plain foreign key and an owner-only policy, a second user could attach a set to someone else's workout. The composite key refused it in the trial. `exercises` is the one exception, see below.
5. **Finished records hold copies.** Sessions copy names, load type and prescription from the plan. They keep a reference to the plan for navigation only.
6. **Every dated record stores an instant, a local date and an IANA time zone.** The local date is set once and changes only when the user edits it. A session belongs to the day it started. Weeks start on Monday.
7. **Unknown is `null`, never zero.**
8. **Half-typed values are saved as drafts.** Changing tabs offline is a full page load, so nothing may live only in component state.
9. **`src/domain` is pure TypeScript.** It imports no React, Dexie or Supabase, and lint enforces this.

## Folders

```
src/app/            routes, kept thin
src/features/       workout, programs, exercises, activities, weight, profile
src/domain/         dates, units, schedule, sets, previous result, rest timer
src/data/local/     Dexie schema and repositories
src/data/sync/      push, pull, conflicts
src/data/remote/    Supabase client and generated types
src/ui/             shared components and theme tokens
supabase/           migrations, built-in exercise library, demo seed
tests/              unit, database, e2e
```

The built-in exercise library ships in a migration because real accounts need it. Demo people and workouts live in the seed, which only runs locally.

## Phase 1 data

Every user table also has `id`, `user_id`, `rev`, `created_at`, `updated_at` and `deleted_at`. Deletes are soft so that other devices learn about them. Index `(user_id, rev)` everywhere and `(user_id, local_date)` on dated tables.

| Table | Holds |
| --- | --- |
| `profiles` | Display name, units, time zone (`null` follows the device), theme |
| `exercises` | One row per variation: name, movement it belongs to, equipment, load type, primary and secondary muscles. `user_id` is `null` for built-in rows, which everyone signed in can read and nobody can change |
| `programs`, `program_workouts` | The program and its workouts, such as Upper Body A |
| `program_schedule` | Weekday with `valid_from` and `valid_to` |
| `program_exercises` | Order, superset group, rest, notes |
| `program_sets` | One row per set: warm-up or working, rep range, target load, RPE or RIR |
| `sessions` | Status (active, completed, discarded), start, finish, local date, time zone, rest timer start and deadline |
| `session_exercises` | Order, copied name, load type, superset group and rest |
| `session_sets` | Copied prescription, actual load, reps and effort, status (planned, completed, skipped) |
| `activities` | Type, custom name, duration, optional distance, commute flag, notes |
| `body_weights` | Weight, date, note |
| `sync_state`, `sync_operations`, `sync_conflicts` | Sync bookkeeping, described below |

- **Built-in exercises** have no owner, so the composite key and the per-person revision counter do not cover them. Policies on tables that reference an exercise check that it is built in or the caller's own. The app downloads the library at first sign-in and again when the library version changes.
- **Load type** is `total`, `per_hand`, `bodyweight`, `bodyweight_added` or `assisted`. A `per_hand` load is the weight of one dumbbell.
- **Loads** are kilograms with five decimals, so pounds survive the round trip. Round only for display.
- **Previous result** is the latest completed session with completed working sets for the same exercise ID.
- **One active session** is an app rule and not a database constraint, because two offline devices can each start one. Show both and let the user decide.

### Recorded now because it cannot be reconstructed later

| Phase 1 detail | Needed by |
| --- | --- |
| Schedule validity dates | 3.5 planned versus completed, 5.2 rescheduling |
| Prescription copied onto each set | 3.6 load suggestions |
| Load type and warm-up flag on each session | 3.2 volume and records |
| Local date and time zone on every record | All weekly figures and trends |

## Sync

**Push.** `push_operations(ops)` runs with the caller's rights, so row-level security still applies. It locks the caller's `sync_state` row, skips operation IDs it has already applied and returns their stored result, checks table names against a fixed list, sets `user_id` itself, and applies the batch in one transaction.

**Revisions.** A trigger stamps each changed row with the next number from the owner's `sync_state` counter. The row lock makes numbers appear in commit order, so a device that pulls "everything after 120" cannot miss a slower write.

**Conflicts.** An update carries the revision it was based on. If the server has moved on, the server row stays, the incoming version goes into `sync_conflicts`, and the app asks which to keep. Different sets edited on two devices are different rows and merge without asking.

**Pull.** `pull_changes(since)` returns rows newer than the device's last revision, in pages. A new device starts from zero.

**When.** After each change, on the browser's `online` event, when the app opens or becomes visible, and with increasing delays after a failure. A web lock keeps this to one tab at a time.

**Sign-out.** If the queue is empty, delete the account's local database. If not, offer to upload now, to sign out and keep the changes hidden on this device for the next sign-in, or to discard them.

**Expired login while offline.** Remember the open account separately from the auth token, so an expired token never blocks a workout in progress.

## Offline shell and updates

- Serwist's Turbopack route builds the service worker. It precaches static assets and the HTML of each app route, and nothing else.
- Record IDs go in the query string (`/workout?id=...`), so one cached page serves every record.
- Leave `experimental.useOffline` off. It makes in-app navigation wait for a connection. Without it, navigation falls back to a cached page load, which took about 0.1 s in the trial.
- Set Serwist's `reloadOnOnline` to `false`. It is on by default and would reload the page mid-workout when the signal returns.
- A new version waits until the user accepts it, and is not offered during an active workout.
- IndexedDB upgrades must keep queued operations. Test each one with a full queue.

## Versions

| Package | Version | Reason |
| --- | --- | --- |
| Node | 24 | Supported until April 2028 |
| Next.js, React | 16.5, 19.3 | Current stable |
| TypeScript | 6.0.3 | Next's lint config and typescript-eslint reject 6.1 and later, including the current 7.1 |
| ESLint | 9.39.5 | Three plugins in Next's lint config reject 10 |
| Tailwind, Zod | 4.3, 4.6 | Current stable |
| Supabase JS, Dexie, Serwist | 2.121, 4.4, 9.6 | Versions used in the trial |
| Vitest | 5.1 | Current stable |
| Playwright | 1.63.0 | Matches the browser installed in the cloud environment |

TanStack Query arrives with online food search in Phase 2, and Recharts with the first charts in Phase 3. Until then every read comes from IndexedDB.

## Theme

Fonts are self-hosted: Manrope for headings and Inter for text. Both support tabular numerals.

| Use | Light | Dark |
| --- | --- | --- |
| Background, text | warm white, charcoal | charcoal, warm white |
| Primary action | forest with warm white text | lime with charcoal text |
| Secondary text | `#62675F` (5.3:1) | stone `#929790` (5.9:1) |
| Warnings and alerts | `#A94517` (5.4:1) | orange `#E97945` (6.1:1) |

Forest on charcoal is 2.1:1 and lime on warm white is 1.1:1, so neither pair may carry text, icons or focus rings.

## Tests

| Level | Covers |
| --- | --- |
| Unit (Vitest) | Everything in `src/domain`, including Brussels midnight and both clock changes |
| Database (Vitest against local Supabase) | Two users against every table and child table, replayed and parallel uploads, conflicts, migrations from empty and from the previous release |
| End to end (Playwright, production build) | The first milestone and the Phase 1 review demo, offline with the server stopped, at 360 px, 390 px and desktop, in both themes |
| Accessibility (axe within Playwright) | Every screen |

CI runs all of these on each push. The repository is public, so CI artifacts are too: use invented data only.
