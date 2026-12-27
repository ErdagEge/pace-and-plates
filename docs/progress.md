# Progress

**Current phase:** Phase 1. Step 1 of 6 is finished and ready for Ege to look at.

**Next task:** [Step 2 of the plan](plan.md#step-2-no-signal-needed). Make the app installable and able to start without a connection, starting from the tested approach in [architecture.md](architecture.md#offline-shell-and-updates-step-2). Then let the person choose between two versions of a set.

## What works today

Signing in and out, Today, starting a planned workout, logging, undoing and correcting sets, half-typed values that survive a refresh, resuming, finishing or discarding, and the history. Every change is saved on the device first and uploaded afterwards. You can lose the connection during a workout and still log sets and finish, as long as the workout stays open.

The app only runs on a developer's computer so far. It is not online.

## Phase 1 tasks

| Brief task | Status | Finished in |
| --- | --- | --- |
| 1.1 Foundation | Partly. Database, sign-in, Today, navigation and demo accounts work. Missing: app icon, offline start, changing units and time zone | Steps 2 and 5 |
| 1.2 Training plans | Started. The tables and 11 built-in exercises exist, and programs can be shown and started. They cannot be edited in the app | Step 3 |
| 1.3 Live logging | Partly. Prefilled values, completing and undoing sets, bodyweight and per-hand loads work. Missing: previous result, adding and skipping sets, blank workouts, rest timer | Step 4 |
| 1.4 Durability | Partly. Local saving, retries, stable IDs and sync status work. Missing: choosing between two versions, protection during updates | Step 2 |
| 1.5 History | Partly. Finishing, resuming, discarding and the history work. Missing: correcting a finished workout, activities, weight, weekly overview | Step 5 |
| 1.6 Field test | Not started | Step 6 |
| Data export (engineering baseline) | Not started | Step 5 |

## Checks run

**Step 1, 27 December 2026.** The automated checks ran on the finished step, from a fresh copy of the repository with an empty database. GitHub repeats them on every push. Checks marked "by hand" ran once, during the work.

| Check | Result |
| --- | --- |
| The step 1 path at 360 px, 390 px and desktop: sign in, start Upper Body A, log a set, refresh, resume, finish, find it in the history | Passed in Chromium, and in WebKit (the engine behind Safari) on GitHub |
| A second person on the same device and on another one sees none of it, and nothing of the first person is left in the browser | Passed |
| 21 browser tests at each of the three sizes, on the production version. Besides the two above: wrong input, undoing and correcting, keyboard only, finishing without a connection, expired sign-in, several tabs, a tab that is asleep, a failed first download, a device without free storage | Passed, and once more in WebKit on GitHub |
| 83 database tests: two people against every table, repeated and parallel uploads, several devices | Passed |
| 64 unit tests: workout rules, loads, Brussels midnight and both clock changes, device storage, sync | Passed |
| By hand: the database tests notice broken rules. Access rules switched off on one table, one weak link between tables, no upload lock | Passed. 10 tests failed as they should, and the rules were put back |
| Every screen in both themes: accessibility rules, no sideways scrolling, buttons at least 44 px high, longest possible names | Passed |
| By hand: fields and buttons stay visible in a window of 360 x 360 px, standing in for the on-screen keyboard | Passed. Not tried with a real keyboard |
| By hand: the README steps from a fresh copy, development and production version | Passed on Linux. Not tried on Windows or a Mac |
| By hand: signing out and straight back in 24 times, with changes on the way and with one or two tabs | Passed. No change was lost |
| By hand: every button and link with the app open and the connection gone | Partly. See the known issues |
| Known security problems in the packages the app uses | None found |

**Not run:** anything on a real phone, in the real Safari, or with a screen reader.

**Before planning, 27 December 2026.** Throwaway code showed that the design works. The offline start is the only part that has not been repeated with the real app yet, see step 2.

| Check | Result |
| --- | --- |
| Production build, server stopped: refresh mid-workout, log a third set, finish, change tabs, close and reopen | Passed in Chromium at 390 px. Not tried in Safari or on a phone |

## Decisions

The starting decisions are in the [plan](plan.md#choices-the-brief-leaves-open).

| Date | Decision |
| --- | --- |
| 27 Dec 2026 | A workout with no finished sets cannot be put in the history. The app offers to discard it instead |
| 27 Dec 2026 | Signing out removes everything from the device. Changes that are not uploaded yet are kept hidden until the same person signs in there again, and the app asks before leaving them behind |
| 27 Dec 2026 | An expired sign-in never closes a workout. The app keeps saving on the device and asks for the password on the profile page |
| 27 Dec 2026 | Tabs do not take turns to sync. Sending something twice is harmless, which makes this simpler than planned |

## Changes to the brief from Ege

None yet.

## Owner feedback

None yet.

## Known issues

- **A new account has nothing to do yet.** It says that workouts will appear, but building a program comes in step 3 and blank workouts in step 4. Use the demo account Robin until then.
- **Without a connection, only an open workout keeps working.** Opening or refreshing the app, starting a workout, signing out, and finishing a workout that was resumed without a connection all end on the browser's error page. The change itself is saved and nothing gets lost. Step 2.
- **When two devices change the same set, the app says so and keeps both versions, but offers no choice yet.** It shows the version that arrived first. Step 2.
- **No way to reset a forgotten password.** It needs an email provider, which the plan has before Phase 4. Until then only an administrator can set a new one.
- **Before the app goes online:** security headers, and a real account for Ege.
