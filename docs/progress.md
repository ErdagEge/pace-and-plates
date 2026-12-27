# Progress

**Current phase:** Phase 1, not started. The plan is written and waiting for Ege's go-ahead.

**Next task:** Step 1 of the [plan](plan.md#step-1-first-set). Create the Next.js project with the versions in [architecture.md](architecture.md#versions), add the first migration (`profiles`, `exercises`, the session tables and sync bookkeeping) and the two-user database test, then build the path from Today to history.

## Phase 1 tasks

| Brief task | Status | Finished in |
| --- | --- | --- |
| 1.1 Foundation | Not started | Steps 1, 2 and 5 |
| 1.2 Training plans | Not started | Step 3 |
| 1.3 Live logging | Not started | Steps 1 and 4 |
| 1.4 Durability | Not started | Steps 1 and 2 |
| 1.5 History | Not started | Steps 1 and 5 |
| 1.6 Field test | Not started | Step 6 |
| Data export (engineering baseline) | Not started | Step 5 |

## Checks run

**27 December 2026, before planning.** These used throwaway code that is not in the repository. They show the design works, not that the app does. Step 1 and step 2 must repeat them as real tests.

| Check | Result |
| --- | --- |
| Production build, server stopped: refresh mid-workout, log a third set, finish, change tabs, close and reopen | Passed in Chromium at 390 px. Not tried in Safari or on a phone |
| Same upload sent four times, three of them at once | Passed: one completed workout, three sets |
| Two devices edit the same set | Passed: both versions kept |
| Second user reads, edits, deletes, or attaches a set to the first user's workout | Passed: all refused |
| Local Supabase (database, auth, API, storage) in the cloud environment | Passed, with the setting below |
| Production build, type check and lint with the pinned versions | Passed |
| Contrast of the brief's colours, tabular numerals in the fonts | Measured, results in [architecture.md](architecture.md#theme) |

## Decisions

The starting decisions are in the [plan](plan.md#choices-the-brief-leaves-open). Later ones go here with a date.

## Changes to the brief from Ege

None yet.

## Owner feedback

None yet.

## Known issues

None yet.

## Working in the cloud environment

- Start Docker with `dockerd`. It is installed but not running.
- Set `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` before `supabase start`. The default registry and its GitHub fallback are blocked by the network settings. The first start takes about 75 seconds.
- Node 24 is in `/opt/node24/bin`. The default `node` is 22.
