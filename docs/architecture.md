# Architecture

For whoever writes code here. The [brief](../PACE_AND_PLATES.md) says what to build and the [plan](plan.md) says in which order. This file covers Phase 1. Extend it when a later phase starts, and build only the current phase's schema.

## Shape

One Next.js app on Vercel, with Supabase for database, auth and storage. The device's IndexedDB is what screens read and write. The server is the synced copy.

```
Screen ── reads ──> IndexedDB, one database per account
   │                   ▲                     │
   └── writes ─────────┘                     │ push_operations(account, operations)
       row + queued operation                ▼
       in one transaction          Supabase Postgres, row-level security
                       ▲                     │
                       └── pull_changes(account, since revision)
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
8. **Half-typed values are saved as drafts.** Changing tabs offline is a full page load, so nothing may live only in component state. Drafts stay on the device and are only for sets that are not ticked.
9. **`src/domain` is pure TypeScript.** It imports no React, Dexie or Supabase, and lint enforces this. Relative imports there end in `.ts`, so that the demo script can run these files with plain Node.
10. **`save()` in `src/data/local` is the only way to change a synced row.** It writes the row and its upload together.

## Folders

```
src/app/               routes, kept thin
src/features/          one folder per area: account, today, training, workout
src/domain/            calendar, loads and workout rules, without screens or storage
src/data/account.ts    who uses this device
src/data/local/        the device database and every read and write
src/data/sync/         upload, download and when to do them
src/data/remote/       Supabase client and generated types
src/ui/                shared components
fixtures/, scripts/    invented people and programs, and the script that creates them
supabase/              local settings and migrations
tests/                 unit, database, e2e
```

The built-in exercise library ships in a migration because real accounts need it. Demo people are created by `npm run db:demo`. It signs in as them, uploads through `push_operations` like the app does, and refuses any database that is not on this machine.

## Phase 1 data

Every user table also has `id`, `user_id`, `rev`, `created_at`, `updated_at` and `deleted_at`. Deletes are soft so that other devices learn about them. Index `(user_id, rev)` everywhere and `(user_id, local_date)` on dated tables. Rows marked with a step do not exist yet.

| Table | Holds |
| --- | --- |
| `profiles` | Display name, units, time zone (`null` follows the device), theme |
| `exercises` | One row per variation: name, movement it belongs to, equipment, load type, primary and secondary muscles. `user_id` is `null` for built-in rows, which everyone signed in can read and nobody can change |
| `programs`, `program_workouts` | The program and its workouts, such as Upper Body A |
| `program_schedule` (step 3) | Weekday with `valid_from` and `valid_to` |
| `program_exercises` | Order, superset group, rest, notes |
| `program_sets` | One row per set: warm-up or working, rep range, target load, RPE or RIR |
| `sessions` | Status (active, completed, discarded), start, finish, local date, time zone, rest timer start and deadline |
| `session_exercises` | Order, copied name, load type, superset group and rest |
| `session_sets` | Copied prescription, actual load, reps and effort, status (planned, completed, skipped) |
| `activities` (step 5) | Type, custom name, duration, optional distance, commute flag, notes |
| `body_weights` (step 5) | Weight, date, note |
| `sync_conflicts`, `private.sync_state`, `private.sync_operations` | Sync bookkeeping, described below. The API does not expose the `private` schema |

- **Built-in exercises** have no owner, so the composite key and the per-person revision counter do not cover them. Policies on tables that reference an exercise check that it is built in or the caller's own. They come along with a download whenever the device's copy is out of date.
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

### Adding a table

1. In the migration, create it with the common columns and a `(parent_id, user_id)` reference, call `private.protect_owned_table`, and add it to `private.synced_tables()`.
2. In the app, add it to `SYNCED_TABLES`, to `Rows`, and to a new version of `LocalDatabase`.
3. Add one row of it to `oneRowInEveryTable` in `tests/database/support.ts`. The privacy tests then cover it, and they fail for a table that is left out.

## Sync

**Operations.** An operation is one thing a person did, such as finishing a workout. It holds one or more row changes and is applied completely or not at all.

**Upload.** `push_operations(account_id, operations)` runs with the caller's rights, so row-level security still applies. It refuses an account other than the one signed in, locks the caller's `sync_state` row, sets `user_id` itself and checks table and column names. Each operation gets one of three answers:

| Answer | Meaning | On the device |
| --- | --- | --- |
| `applied` | Saved, with the new revision of every row. The answer is stored, and a repeated operation gets the same one | Leaves the queue |
| `conflict` | Another device changed one of the rows first. The operation goes into `sync_conflicts` with the server's rows | Shows the server's version and keeps the operation until the person chooses (step 2) |
| `failed` | Refused by a rule. Later operations still run | Stays as it is, and is sent once more each time the app opens |

**Revisions.** A trigger stamps each changed row with the next number from the owner's `sync_state` counter. The row lock makes numbers appear in commit order, so a device that downloads "everything after 120" cannot miss a slower write. An edit carries the revision it was based on, which is how a conflict is noticed. Different sets edited on two devices are different rows and merge without asking.

**Download.** `pull_changes(account_id, since)` returns rows newer than the device's last revision, in pages. The device writes all pages in one transaction and skips rows with unsent edits. A new device starts from zero.

**When.** After each change, on the browser's `online` event, when the app opens or becomes visible, and 2 to 60 seconds after a failure. Tabs do not coordinate. Repeating an upload is harmless, because the server answers it the same way and the device ignores an answer it already recorded.

**Who.** `pace.account` in `localStorage` says whose data to show. It is separate from the sign-in, so an expired sign-in never blocks a workout in progress. The app then keeps saving on the device and asks for the password on the profile page.

**Sign-out.** The app first uploads what is waiting, for up to five seconds, and asks before leaving anything behind. The sign-in page then forgets the sign-in and deletes the local database of everyone who used this device, except where the queue is not empty. Those changes stay hidden and upload when their owner signs in again. The same clean-up runs after every sign-in, for everyone else.

**Sleeping tabs.** A tab that is asleep can hold up the deletion of a database, and later an upgrade as well. Nobody else is kept waiting for it. If the app cannot open its own database within three seconds, it asks to close the other tabs.

## Offline shell and updates (step 2)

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
| Supabase JS, Dexie | 2.121, 4.4 | Versions used in the trial |
| Serwist (step 2) | 9.6 | Version used in the trial |
| Radix UI | 1.10 | Dialogs that work with a keyboard and a screen reader |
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

Forest on charcoal is 2.1:1 and lime on warm white is 1.1:1, so neither pair may carry text, icons or focus rings. Borders of input fields reach 3:1. The tokens are in `src/app/globals.css`.

## Tests

| Level | Covers |
| --- | --- |
| Unit (`tests/unit`) | Everything in `src/domain`, including Brussels midnight and both clock changes. Device storage and sync against a pretend server |
| Database (`tests/database`) | Two people against every table and child table, repeated and parallel uploads, conflicts, and the app's own sync code with several devices |
| Browser (`tests/e2e`, production build) | The first milestone, a second person on the same device, logging, sign-in problems, several tabs. At 360 px, 390 px and desktop, and in WebKit on GitHub. Any browser error fails the test, except a request that failed or was cut off |
| Every screen (`tests/e2e/screens.test.ts`) | Accessibility rules (axe), sideways scrolling and the size of buttons, in both themes and with the longest names |

Step 2 adds the offline start with the server stopped. Once the app is online, migrations are also tested from the previous release.

GitHub runs everything on each push. The repository is public, so test reports are too: use invented data only.
