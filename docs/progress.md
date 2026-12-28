# Progress

**Current phase:** Phase 1. Steps 1 and 2 of 6 are finished. The app is being put online, so that Ege can try it on the iPhone.

**Next task:** Put it online. Ege said yes on 28 December 2026, and both free accounts are connected to Claude. The database is online in Frankfurt, with the same structure and access rules as the tested one. What is left, in this order:

1. Ege connects GitHub to the Vercel account, and gives the Vercel team a neutral name, because the public repository shows it with every release. Ege also switches sign-ups off in the Supabase dashboard, creates their own login there, and merges the pull request with the security headers. The connectors have no tool for the first four.
2. The agent creates the website with the two settings, for production only, and lets Vercel build `main`. The steps are in [Releases](architecture.md#releases).
3. The agent checks from outside that sign-ups are off, runs the live check with two temporary accounts and deletes them.
4. Ege opens the app on the iPhone and adds it to the Home Screen.

Afterwards continue with [step 3](plan.md#step-3-your-programs).

## What works today

Signing in and out, Today, starting a planned workout, logging, undoing and correcting sets, half-typed values that survive a refresh, resuming, finishing or discarding, and the history.

All of this works without a connection, too. The app opens from the device, every change is saved there first, and everything uploads once when the connection is back. A line above the tabs says when something is only on this device. When two devices changed the same set or workout, both versions are shown and one is chosen. The app can be added to the Home Screen, and a new version starts only between workouts.

The app only runs on a developer's computer so far. Its database is online, but the app is not, so it has not been on a phone.

## Phase 1 tasks

| Brief task | Status | Finished in |
| --- | --- | --- |
| 1.1 Foundation | Partly. Database, sign-in, Today, navigation, demo accounts, app icon and offline start work. Missing: changing units and time zone | Step 5 |
| 1.2 Training plans | Started. The tables and 11 built-in exercises exist, and programs can be shown and started. They cannot be edited in the app | Step 3 |
| 1.3 Live logging | Partly. Prefilled values, completing and undoing sets, bodyweight and per-hand loads work. Missing: previous result, adding and skipping sets, blank workouts, rest timer | Step 4 |
| 1.4 Durability | Finished for everything that exists. The rest timer and the program editor get the same treatment when they arrive | Step 2 |
| 1.5 History | Partly. Finishing, resuming, discarding and the history work. Missing: correcting a finished workout, activities, weight, weekly overview | Step 5 |
| 1.6 Field test | Not started | Step 6 |
| Data export (engineering baseline) | Not started | Step 5 |

## Checks run

GitHub repeats the automated checks on every push. Checks marked "by hand" ran once, during the work.

**Preparing to go online, 28 December 2026.**

| Check | Result |
| --- | --- |
| Everything from steps 1 and 2 again on the new code: 32 browser tests at each of the three sizes, 84 database tests, 75 unit tests | Passed |
| The same 32 browser tests in WebKit, the engine behind Safari, on GitHub | 31 passed. The one from step 2 only runs in Chromium |
| New: a password cannot end up in the address, the app sends nothing to other addresses, and no other website can show it. Both tests fail without the security headers | Passed |
| By hand: a rehearsal with Vercel's own build tool and its routing rules on this machine, 32 browser tests at 390 px | Passed. 12 of them once more with a deployment ID, which breaks the offline start in the old code |
| By hand: the migrations under the stricter rules of new Supabase projects give visitors and signed-in people the same rights | Passed |
| By hand: the comparison of two databases notices broken rules, such as a missing policy, a right for visitors or a changed function | Passed, 10 of 10 |
| By hand: the live check, against the rehearsal. It also notices a right for visitors that was given on purpose | Passed, 4 of 4 |
| By hand: development version, type check without settings, a build without a database stops | Passed |
| By hand: the online database after the four migrations. All nine lines of the comparison are the same as in the tested one, and Supabase's own check gives no warnings | Passed |
| By hand, in the online database: two temporary people cannot see, change or add to each other's records, and a visitor sees nothing. The test was undone at the end | Passed |

**Not run:** anything on the real Vercel, and the app together with the online database.

**Step 2, 27 December 2026.**

| Check | Result |
| --- | --- |
| The offline part of the review demo with the server switched off: two sets with a connection, then none, refresh, a third set, finish, reconnect twice. The server's first answer is lost on purpose, so the phone sends everything again. The result is one finished workout with exactly three sets | Passed |
| Without the server: open and refresh every screen, start, log and finish a workout, sign out | Passed |
| A new version waits until the workout is over. Opening the app again also starts it, and keeps what was not uploaded | Passed |
| A set logged on two devices, and a workout finished on one and discarded on the other: both versions are shown, one is chosen, and the other device gets it | Passed |
| Everything from step 1 again on the new code: 30 browser tests at each of the three sizes, 84 database tests, 75 unit tests | Passed |
| The same 30 browser tests in WebKit, the engine behind Safari, on GitHub | 29 passed. The one below only runs in Chromium |
| When the browser cannot read the stored app, as in older Safari versions, the app opens from the server | Passed in Chromium |
| By hand: every button and link with the app's server gone | Passed, 21 of 21 |
| By hand: Chromium accepts the app as installable, and all icons are there | Passed |
| By hand: closing the app and opening it again at once while a new version waits, 234 times | It opened every time |
| By hand: the README steps from a fresh copy, also going from the production version back to development | Passed on Linux |

**Not run:** anything on a real iPhone or in the real Safari, such as adding the app to the Home Screen, the icon there, what iOS keeps when it closes the app, and the on-screen keyboard. Also not run: a screen reader, and the setup steps on Windows or a Mac.

**Step 1, 27 December 2026.** From a fresh copy of the repository with an empty database.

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
| Known security problems in the packages the app uses | None found |

## Decisions

The starting decisions are in the [plan](plan.md#choices-the-brief-leaves-open).

| Date | Decision |
| --- | --- |
| 27 Dec 2026 | A workout with no finished sets cannot be put in the history. The app offers to discard it instead |
| 27 Dec 2026 | Signing out removes everything from the device. Changes that are not uploaded yet are kept hidden until the same person signs in there again, and the app asks before leaving them behind |
| 27 Dec 2026 | An expired sign-in never closes a workout. The app keeps saving on the device and asks for the password on the profile page |
| 27 Dec 2026 | Tabs do not take turns to sync. Sending something twice is harmless, which makes this simpler than planned |
| 27 Dec 2026 | Ege uses an iPhone. What iPhones do differently is checked first |
| 27 Dec 2026 | When two devices change the same set, the version that arrived first counts until the person chooses. Only the device that came second asks |
| 27 Dec 2026 | A new version of the app starts when the app is opened the next time. An "Update" button offers it earlier, but never during a workout |
| 27 Dec 2026 | The part that opens the app offline is our own small one. The library from the trial brought a second build tool along and made every tap offline a full page load |
| 28 Dec 2026 | Ege: put the app online now, with free Supabase and Vercel accounts |
| 28 Dec 2026 | Only `main` goes online. There are no preview versions, because they would work with real data |
| 28 Dec 2026 | The online database changes before the app, and only in ways the version already on the phone can live with |

## Changes to the brief from Ege

None yet.

## Owner feedback

None yet.

## Known issues

- **A new account has nothing to do yet.** It says that workouts will appear, but building a program comes in step 3 and blank workouts in step 4. That goes for Ege's own account online, too, unless the agent enters a program into it. On a developer's computer, use the demo account Robin.
- **The very first visit needs a connection.** The app has to reach the device once. That takes a moment after the page is visible.
- **A choice between two versions waits on one device only.** It appears on the device whose change arrived second, and is not visible on the other one.
- **No way to reset a forgotten password.** It needs an email provider, which the plan has before Phase 4. Until then only an administrator can set a new one.
- **No automatic backups online.** The free Supabase plan has none and pauses after a week without use. The phone keeps its full copy either way.
