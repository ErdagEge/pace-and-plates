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

1. **Signed-in screens are static client pages.** No private data in server-rendered HTML or in what the service worker stores. Client-side route guards are a convenience. Row-level security is the protection.
2. **"Saved" means committed to IndexedDB.** The changed rows and their queued operation go in the same transaction.
3. **The device creates IDs.** Rows and operations get UUIDs before they are sent, so a retry cannot create a second one.
4. **Child rows prove their owner.** Every user table has `user_id`, and child tables reference their parent by `(parent_id, user_id)`. With a plain foreign key and an owner-only policy, a second user could attach a set to someone else's workout. The composite key refused it in the trial. `exercises` is the one exception, see below.
5. **Finished records hold copies.** Sessions copy names, load type and prescription from the plan. They keep a reference to the plan for navigation only.
6. **Every dated record stores an instant, a local date and an IANA time zone.** The local date is set once and changes only when the user edits it. A session belongs to the day it started. Weeks start on Monday.
7. **Unknown is `null`, never zero.**
8. **Half-typed values are saved as drafts.** A phone can close the app at any moment, so nothing a person typed may live only in component state. Drafts stay on the device: `drafts` holds sets that are not ticked, and `form_drafts` holds forms that wait for "Save".
9. **`src/domain` is pure TypeScript.** It imports no React, Dexie or Supabase, and lint enforces this. Relative imports there end in `.ts`, so that the demo script can run these files with plain Node.
10. **`save()` in `src/data/local` is the only way to change a synced row.** It writes the row and its upload together.

## Folders

```
src/app/               routes, kept thin
src/features/          one folder per area: account, exercises, forms, programs, shell, sync,
                       today, training, workout
src/domain/            calendar, plans, schedule, exercises, loads and workout rules, without
                       screens or storage
src/data/account.ts    who uses this device
src/data/local/        the device database and every read and write
src/data/sync/         upload, download and when to do them
src/data/remote/       Supabase client and generated types
src/ui/                shared components
fixtures/, scripts/    invented people and programs, and the script that creates them
supabase/              local settings and migrations
tests/                 unit, database, e2e, update, live
```

The built-in exercise library ships in a migration because real accounts need it. Demo people are created by `npm run db:demo`. It signs in as them, uploads through `push_operations` like the app does, and refuses any database that is not on this machine.

## Phase 1 data

Every user table also has `id`, `user_id`, `rev`, `created_at`, `updated_at` and `deleted_at`. Deletes are soft so that other devices learn about them. Index `(user_id, rev)` everywhere and `(user_id, local_date)` on dated tables. Rows marked with a step do not exist yet.

| Table | Holds |
| --- | --- |
| `profiles` | Display name, units, time zone (`null` follows the device), theme |
| `exercises` | One row per variation: name, movement it belongs to, equipment, load type, primary and secondary muscles. `user_id` is `null` for built-in rows, which everyone signed in can read and nobody can change |
| `programs`, `program_workouts` | The program and its workouts, such as Upper Body A |
| `program_schedule` | A weekday on which a workout is planned, with `valid_from` and `valid_to`, the first day it no longer counts |
| `program_exercises` | Order, superset group, rest, notes. `sets_version` gets a new value with every edit of its sets |
| `program_sets` | One row per set: warm-up or working, rep range, target load, RPE or RIR |
| `sessions` | Status (active, completed, discarded), start, finish, local date, time zone, rest timer start and deadline |
| `session_exercises` | Order, copied name, load type, superset group and rest |
| `session_sets` | Copied prescription, whether it was added during the workout, actual load, reps and effort, status (planned, completed, skipped) |
| `activities` (step 5) | Type, custom name, duration, optional distance, commute flag, notes |
| `body_weights` (step 5) | Weight, date, note |
| `sync_conflicts`, `private.sync_state`, `private.sync_operations` | Sync bookkeeping, described below. The API does not expose the `private` schema |

- **Built-in exercises** have no owner, so the composite key and the per-person revision counter do not cover them. Policies on tables that reference an exercise check that it is built in or the caller's own. They come along with a download whenever the device's copy is out of date.
- **Load type** is `total`, `per_hand`, `bodyweight`, `bodyweight_added` or `assisted`. A `per_hand` load is the weight of one dumbbell.
- **Loads** are kilograms with five decimals, so pounds survive the round trip. Round only for display.
- **The schedule of past weeks never changes.** New weekdays end the old rows today and add others. Nothing is planned on a date itself, it always follows from the rows.
- **A superset** is a number that neighbouring exercises share. Changing the order renumbers them.
- **Previous result** is the latest completed session with completed working sets for the same exercise ID. An exercise that a workout has twice is compared with the first and the second time.
- **One active session** is an app rule and not a database constraint, because two offline devices can each start one. Show both and let the user decide.

### Recorded now because it cannot be reconstructed later

| Phase 1 detail | Needed by |
| --- | --- |
| Schedule validity dates | 3.5 planned versus completed, 5.2 rescheduling |
| Which sets were added during a workout | 3.5 planned versus completed |
| Prescription copied onto each set | 3.6 load suggestions |
| Load type and warm-up flag on each session | 3.2 volume and records |
| Local date and time zone on every record | All weekly figures and trends |

### Adding a table

1. In the migration, create it with the common columns and a `(parent_id, user_id)` reference, call `private.protect_owned_table`, and add it to `private.synced_tables()`.
2. In the app, add it to `SYNCED_TABLES`, to `Rows`, and to a new version of `LocalDatabase`.
3. Add one row of it to `oneRowInEveryTable` in `tests/database/support.ts`. The privacy tests then cover it, and they fail for a table that is left out.

## During a workout

**Filled in is not recorded.** `fillIn` in `src/domain/last-time.ts` works out what the fields of an open set show, from last time, the plan and the sets done today. None of it is stored until the set is ticked.

**Added sets.** A planned set that was not done stays in the history as skipped or not done. One that was added during the workout disappears, because nobody misses it. `isShown` and `countSets` in `src/domain/session.ts` hold this rule.

**The rest timer** is two moments on the session: when the rest started and when it ends. Nothing counts in the background. The screen compares them with the clock, so it is right after the phone was locked or the app was closed. The timer is uploaded in operations of its own (`REST_TIMER`). They do not count as something that is only on this device, because nobody would miss them.

**Help from the phone.** The sound and the screen that stays on work only while the app is open, and the phone can refuse both. So neither is ever the only sign that a rest is over. Browsers allow sound only after a tap, so `readySound` belongs to the tap that ticks a set.

**Switches.** What someone switches on or off for this device is in `switches`, in the database of the account. In `localStorage` it would stay behind after signing out.

## Sync

**Operations.** An operation is one thing a person did, such as finishing a workout. It holds one or more row changes and is applied completely or not at all.

**Upload.** `push_operations(account_id, operations)` runs with the caller's rights, so row-level security still applies. It refuses an account other than the one signed in, locks the caller's `sync_state` row, sets `user_id` itself and checks table and column names. Each operation gets one of three answers:

| Answer | Meaning | On the device |
| --- | --- | --- |
| `applied` | Saved, with the new revision of every row. The answer is stored, and a repeated operation gets the same one | Leaves the queue |
| `conflict` | Another device changed the same thing first. Nothing is saved, and the operation goes into `sync_conflicts` with the server's rows | Shows the server's version. The one from this device waits until the person chooses, see below |
| `failed` | Refused by a rule. Later operations still run | Stays as it is, and is sent once more each time the app opens |

**Revisions.** A trigger stamps each changed row with the next number from the owner's `sync_state` counter. The row lock makes numbers appear in commit order, so a device that downloads "everything after 120" cannot miss a slower write.

**Clashes.** Changes to different rows are combined without asking. For the same row it depends on which function in `src/data/local/save.ts` made the change:

| Function | For | It clashes when another device |
| --- | --- | --- |
| `update` | Ticking, correcting, undoing and skipping sets | changed anything in the row. The change carries the revision it was based on |
| `edit`, `remove` | Programs, planned exercises, own exercises, finishing and discarding a workout | changed one of the same values, or deleted the row. The change carries the values it replaces, in `was` |
| `overwrite` | Order, supersets and weekdays. The rest timer, rest times and warm-ups of a workout | never. The last change counts, and nobody is asked |

To a person the sets of a planned exercise are one thing. An edit replaces all of them and gives `sets_version` a new value, so two devices never end up with a mixture.

When an operation clashes, the rows it adds are gone. So one that can clash adds nothing but the sets of an exercise. Weekdays and the rest timer go in operations of their own.

**Two versions.** Only the device that uploads second has a conflict. It moves its version to the local table `own_versions` and shows the server's. `/choose` offers both. Keeping the own version is an ordinary edit on top of the server's, so it reaches every device and can conflict again. Editing the same thing by hand settles the question too, and so does the other device when it saves the same values. Nobody is asked about a difference they could not see, such as the second a set was ticked. `src/data/local/choices.ts` holds these rules. `sync_conflicts` on the server is only a second copy, in case the device is lost.

Two cases are easy to get wrong. While another edit of the same thing waits to be sent, the device still shows its own version, so comparing the two says nothing and the question has to stay. And deleting a program or a workout wins over every change inside it, so there is nothing to ask.

**Download.** `pull_changes(account_id, since)` returns rows newer than the device's last revision, in pages. The device writes all pages in one transaction. Where a row has unsent edits, it puts them on top of what arrived. If the two contradict, it keeps its own row until the server has answered. The mark up to which everything is here never moves past a row that was held back like that, so it is fetched again. A new device starts from zero.

**When.** After each change, on the browser's `online` event, when the app opens or becomes visible, and 2 to 60 seconds after a failure. Tabs do not coordinate. Repeating an upload is harmless, because the server answers it the same way and the device ignores an answer it already recorded.

**Who.** `pace.account` in `localStorage` says whose data to show. It is separate from the sign-in, so an expired sign-in never blocks a workout in progress. The app then keeps saving on the device and asks for the password on the profile page.

**Sign-out.** The app first uploads what is waiting, for up to five seconds, and asks before leaving anything behind. The sign-in page then forgets the sign-in and deletes the local database of everyone who used this device, except where something is not uploaded, a choice is still open or a form was not saved. Those stay hidden and continue when their owner signs in again. The same clean-up runs after every sign-in, for everyone else.

**Sleeping tabs.** A tab that is asleep can hold up the deletion of a database, and later an upgrade as well. Nobody else is kept waiting for it. If the app cannot open its own database within three seconds, it asks to close the other tabs.

## The app on the device

**What is stored.** A service worker keeps one complete version of the app: for each page its HTML and what Next.js asks for when a link to it is tapped, plus all scripts, styles and fonts. Everything opens from there, with or without a connection. If reading fails, as it did in Safari 16.4 and 17, the server answers. Requests to Supabase pass by untouched, and nothing personal is stored.

**Where.** `src/features/shell/service-worker.ts` holds the worker. `src/app/sw.js/route.ts` writes it during the build, together with a list of every `page.tsx` and every file in `.next/static`. A new page is included by itself, as long as it is static and takes its record ID from the query string (`/workout?id=...`).

**Why our own.** Serwist worked in the trial, but it brings a second build tool along, and without a connection every tap on a link ended in a full page load.

**Versions never mix.** A version is used only when all of it has arrived, and each of its pages must name it. The version is the time the build started, set in `next.config.ts`. The build ID of Next.js does not work for this: with a deployment ID, which Vercel can set, it is the same for every build.

**Loading ahead.** Next.js likes to fetch the pages behind visible links. All links come from `src/ui/link.tsx`, which switches that off, and lint refuses the ones of Next.js. The pages are here anyway, and loading ahead did harm: with version 16.5.3 the next screen stays empty for good when someone taps a link while its page is under way and that request fails. The worker used to refuse such requests, so this could happen on the first visit, in the moment it took over.

**Empty screens.** When nothing has appeared after five seconds, the root layout offers to load the page again (`src/ui/never-empty.tsx`), because an app on the Home Screen has no button for that. It works without any script, since a missing one can be the reason. That can only happen on a first visit, because later all scripts come from the device. WebKit is peculiar there in two ways:

- While scripts are on their way, it draws nothing until the page has something of a certain size to show. That is why the message has an icon.
- When the script gets lost that Next.js announces with `<link rel="preload">`, it fails again at once whenever the page is loaded, without a request, until the page is closed. A second script element with the same address fails as well. That is why the message says to close the app.

**Updates.** The browser looks for a new version when the app is opened. The app also looks when it becomes visible, at most once an hour. A new version downloads in the background and then waits. It starts when the app is opened the next time, or with the "Update" button, which never appears during an active workout. Safari can start a waiting version without sending `activate`, so old versions are also removed whenever a page is opened.

**Upgrading IndexedDB** must keep everything that is not uploaded. A version of `LocalDatabase` that has been online never changes, a new one adds to it. `tests/unit/storage.test.ts` upgrades a full queue, drafts and an open choice, and `npm run test:update` does the same in real browsers.

**iPhones.** There is no install button, so the sign-in page and the profile explain the steps in the browser of an iPhone. The app on the Home Screen has a storage of its own and asks for a new sign-in. It requests persistent storage, which iPhones grant to Home Screen apps without a question. All icons are drawn from `src/app/icon.svg`. The status bar keeps its default look, because content behind it has open bugs in current iOS versions. The oldest version the app has to run on is iOS 16.4, as for Next.js. The type check refuses newer parts of JavaScript (`lib` in `tsconfig.json`), but it does not know what browsers added since.

**Between screens.** The `Suspense` boundary is in the layout of the signed-in pages, so the previous screen stays until the next one is complete.

**Development** stores nothing. Its `/sw.js` removes a production version that the browser still has from the same address.

**Security headers.** `next.config.ts` sets them for every address. The browser loads nothing from elsewhere, talks only to this app and its database, and shows the app in no other website. A new service that the app talks to has to be added there. Browsers may not send forms by themselves, because one that sends the sign-in form before the app has started would put the password into the address. Inline scripts are allowed, because the pages are written during the build and carry their content in them. Stored pages keep the headers they arrived with, so a change comes with the next version. Development has no such headers, because React and reloading need more than they allow.

## Releases

Vercel builds `main` and serves it. `vercel.json` switches off every other branch, so nothing unfinished reaches real data. The two required [settings](../README.md#settings) exist for production only, and a build without them stops.

A phone keeps using the version it has stored until the app is opened again, and uploads what was done in the meantime. So the online database always serves an older version of the app as well, and it changes first:

1. **Write migrations that the version online can live with.** Add tables, columns that may be empty or have a default, and functions. What is renamed, removed or made stricter goes in a later release, when no phone needs it any more. A migration that ran online is never edited.
2. **Test the upgrade** from the release that is online, with data in it, besides the empty database. GitHub does this on every push, [see below](#the-update-check).
3. **Apply it online** before the pull request is merged. The Supabase connector gives a migration a version number of its own. Change it in `supabase_migrations.schema_migrations` to the one in the file name.
4. **Compare.** `npx supabase db query --file supabase/compare.sql` shows the local structure and access rules as one fingerprint per kind. The same query has to give the same lines online.
5. **Merge.** Vercel builds the new version and switches when it is complete. A new session starts by reading `docs/progress.md` on `main`, so the pull request already says there what is true after the merge.
6. **Check the live app.** Create two temporary accounts with `tests/live/accounts.sql`, run `npm run test:live`, and delete them again, also before another try. The run needs the address of the app in `LIVE_URL`, the password from the first step in `LIVE_PASSWORD`, and the two settings of the online version. The Vercel connector shows the address and the settings. They are not written down here, because the repository is public.

If the order is mixed up, nothing is lost: the server refuses what it does not know, and the device keeps it and sends it again. In the other direction, an old version cannot download rows of a table it does not know. It keeps uploading, and downloads everything after its update.

### The update check

`npm run test:update` starts with the database, the demo accounts and the app of `main`, which is the version online. In the middle of a workout it changes the database, then the app. Unsent sets, half-typed values, an open question between two devices and everything saved earlier have to survive. A phone that still has the old app has to work with the changed database. It also refuses a changed migration that ran online.

By hand it needs a second folder, and it empties the local database:

```bash
git fetch origin main && git worktree add ../online FETCH_HEAD
(cd ../online && npm ci && npm run db:start && npm run db:reset)
ONLINE_VERSION=../online npm run test:update
```

Repeat the second line before another try. `npm run db:reset` here and `git worktree remove --force ../online` clean up.

## Versions

| Package | Version | Reason |
| --- | --- | --- |
| Node | 24 | Supported until April 2028 |
| Next.js, React | 16.5, 19.3 | Current stable |
| TypeScript | 6.0.3 | Next's lint config and typescript-eslint reject 6.1 and later, including the current 7.1 |
| ESLint | 9.39.5 | Three plugins in Next's lint config reject 10 |
| Tailwind, Zod | 4.3, 4.6 | Current stable |
| Supabase JS, Dexie | 2.121, 4.4 | Versions used in the trial |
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
| Unit (`tests/unit`) | Everything in `src/domain`, including Brussels midnight and both clock changes. Device storage and its upgrade, sync and the choice between two versions against a pretend server |
| Database (`tests/database`) | Two people against every table and child table, repeated and parallel uploads, conflicts, and the app's own sync code with several devices. `random.test.ts` lets three devices edit one plan or log one workout at random, with lost answers in between, and in the end all of them have to hold the same |
| Browser (`tests/e2e`, production build) | The first milestone, a second person on the same device, building and changing a program, logging, last time's results, the rest timer, blank workouts, sign-in problems, several tabs, two devices, the app without its server, updates and the security headers. At 360 px, 390 px and desktop, and in WebKit on GitHub. Any browser error in any tab fails the test, except a request that failed or was cut off |
| Every screen (`tests/e2e/screens.test.ts`) | Accessibility rules (axe), sideways scrolling and the size of buttons, in both themes and with the longest names |
| Update (`tests/update`) | A release that arrives in the middle of a workout, [see above](#the-update-check). On GitHub the phone runs WebKit |
| Live (`tests/live`) | After a release, the app at its real address with two temporary accounts: a workout with a lost connection, privacy, closed sign-ups and the security headers. See [Releases](#releases) |

`tests/e2e/servers.ts` stands between each browser and the two real servers, the app and the database. A test can switch them off for one device, lose single requests or answers, leave requests without an answer for good, and put a new version of the app online. Use this to take a connection away. Playwright's own ways, `page.route` and `setOffline`, do not work in WebKit once a service worker answers ([issue 42775](https://github.com/microsoft/playwright/issues/42775)).

GitHub runs everything except the live tests on each push. The repository is public, so test reports are too: use invented data only.
