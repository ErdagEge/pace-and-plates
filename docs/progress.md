# Progress

**Current phase:** Phase 1. Steps 1 to 4 of 6 are finished and online, step 4 since 31 December 2026.

**Next task:** [Step 5](plan.md#step-5-the-rest-of-your-week). Ege tries step 4 on the iPhone, and what that shows comes first.

## What works today

**Training.** Today shows what is planned and starts it. Any other workout can be started as well. Logging, undoing and correcting sets, resuming, finishing or discarding, and the history.

**Between sets (step 4).** Every exercise shows the results of last time and fills them in, and only ticked sets count. The next set is marked, also through supersets. Ticking a set starts the rest, which stays right when the phone is locked or the app is closed. Its end can be heard, and the screen can stay on. Sets can be added, skipped, taken back and counted as warm-ups, exercises can be added, and a workout can start blank.

**Programs.** Workouts with weekdays, and exercises in any order with sets, rep ranges, target loads, RPE or RIR, rest, supersets and notes. The library has 173 exercises with search and filters, and takes your own. Changing a program leaves finished workouts as they were, and past weeks keep the weekdays they had.

**Without a connection.** The app opens from the device, every change is saved there first, and everything uploads once when the connection is back. A line above the tabs says when something is only on this device. What was typed and not saved survives a refresh, in a workout as well as in a form. When two devices changed the same program, what fits together is combined. Where they contradict each other, both versions are shown and one is chosen. A new version of the app starts only between workouts.

**Online:** all of this. Only Ege has an account there, and sign-ups are off. On Ege's iPhone the app opens from the Home Screen, also without a connection.

## Phase 1 tasks

| Brief task | Status | Finished in |
| --- | --- | --- |
| 1.1 Foundation | Partly. Database, sign-in, Today, navigation, demo accounts, app icon and offline start work. Missing: changing units and time zone | Step 5 |
| 1.2 Training plans | Finished | Step 3 |
| 1.3 Live logging | Finished | Step 4 |
| 1.4 Durability | Finished for everything that exists, the program editor and the rest timer included | Step 2 |
| 1.5 History | Partly. Finishing, resuming, discarding and the history work. Missing: correcting a finished workout, activities, weight, weekly overview | Step 5 |
| 1.6 Field test | Not started | Step 6 |
| Data export (engineering baseline) | Not started | Step 5 |

## Checks run

GitHub repeats the automated checks on every push. Checks marked "by hand" ran once, during the work.

**Step 4, 31 December 2026.** On this machine, before it went online.

| Check | Result |
| --- | --- |
| The next workout shows 11/10/8 at 24 kg as last time and fills it in. Typing replaces a grey value, and nothing counts until it is ticked. A new load in the plan is filled in from then on, and the finished workouts stay as they were | Passed |
| The rest timer is right after 40 seconds with the phone locked, and after the app was closed and opened again, without a connection | Passed with a simulated clock |
| Skipping and extending a rest, other rest times, no timer, and three notes at the end of a rest unless they are switched off | Passed |
| A superset takes turns and rests after its last exercise. Sets are added, skipped, taken back and counted as warm-ups. A blank workout is put together without a connection | Passed |
| The screen stays on when someone wants that, and a phone that refuses is explained | Passed with a stand-in for the phone |
| Everything from steps 1 to 3 again on the new code: 59 browser tests at each of the three sizes, 122 database tests, 189 unit tests | Passed |
| The same 59 browser tests in WebKit, the engine behind Safari, on GitHub | 58 passed. One only runs in Chromium |
| The version online is replaced by the new one in the middle of a workout. New: last time's results are there without a connection afterwards, and a phone that still has the old app can train with the changed database | Passed. On GitHub the phone runs WebKit |
| On a network that accepts every request and never answers, the app opens from the device, logs a set and finishes the workout. Everything uploads later | Passed |
| By hand: three devices change one plan or log one workout at random, with lost answers in between | Passed, 150 of 150 |
| By hand: nothing on Today, Training and the workout moves after the page has opened. The version from step 3 still shows the jump on Training | Passed |
| By hand: two years of training, 416 workouts. In a browser slowed down six times, ticking a set takes up to 0.3 seconds, and 0.2 with a short history. The first download on a new device takes 4 seconds, or 33 when slowed down | Passed |
| By hand: the sound, recorded from the app: three clean notes, not too loud | Passed |
| By hand: after the upgrade the database is built exactly like a new one | Passed |

**A rare fault found and corrected.** Twice, an automatic test found the next screen empty after a tap. The cause is in Next.js, which loads screens ahead: when someone taps while such a request is under way and it then fails, the screen stays empty until the app is opened again. Nothing is lost. The version from step 3 has it as well, on the first visit while the app is being stored on the device. When the moment is forced, the old code fails every time and the new one never. Should a screen ever stay empty for another reason, it offers to load again after five seconds. When a script gets lost on the very first visit, that does not help in Safari, so the message also says to close the app and open it again.

**Not run:** the sound, the screen that stays on, logging with the on-screen keyboard and updating the app on a real iPhone. A screen reader.

**Step 4 goes online, 31 December 2026.** On the real app and the real database, with temporary accounts that were deleted afterwards.

| Check | Result |
| --- | --- |
| The live check: sign-ups are off, the security headers arrive, a workout gets through a lost connection, and only its owner can see it | Passed, 4 of 4 |
| By hand: the version from step 3 trains with the changed database | Passed |
| By hand: the real update. A phone was in the middle of a workout, with a set that was not uploaded and a half-typed value. It went on, got the new app when it was opened again, and nothing was lost. Last time's results came from a workout in the old version. A phone without a workout got the "Update" button | Passed |
| By hand, in the new version: the rest timer is right after the app was closed and opened again, an added set counts, and a blank workout is trained | Passed |
| By hand: the screen stays on with a real lock from the browser, which ends with the workout | Passed in Chromium |
| By hand: the online database is built exactly like the tested one | Passed |
| By hand: the server logged no errors except the 12 forbidden requests that the live check makes on purpose | Passed |

**Step 3, 28 December 2026.** On this machine, before it went online.

| Check | Result |
| --- | --- |
| Build a program, train it, change it: the finished workout stays as it was. A new weekday counts from the day it was chosen, and past weeks keep the old one | Passed |
| Two devices edit one exercise: what fits is combined, and the rest is asked about | Passed |
| A form that was left is still filled in, exercises change places with the keyboard too, and a program is made and trained with the servers switched off | Passed |
| Everything from steps 1 and 2 again on the new code: 43 browser tests at each of the three sizes, 114 database tests, 130 unit tests | Passed |
| The same 43 browser tests in WebKit, the engine behind Safari, on GitHub | 42 passed. One only runs in Chromium |
| New, on every push: the version online is replaced by the new one in the middle of a workout. Unsent sets, half-typed values, an open question and everything saved earlier are still there | Passed. On GitHub the phone runs WebKit |
| By hand: three devices edit one workout at random, with lost answers in between | Passed, 210 of 210. Earlier rounds had found a mistake in the sync, which is corrected and has a test of its own |
| By hand: the tests notice broken rules. Seven in the sync, four in a change of the database, three ways to lose something on the phone during an update | Passed, 14 of 14. One needed a stricter test first |
| By hand: a longer rehearsal of the release. It is taken back and published again, one of two tabs updates, and an old phone works next to a new laptop | Passed. It found the error page listed under known issues |
| By hand: the 32 browser tests of the version online, with the new database | Passed at 390 px |
| By hand: after the upgrade the demo accounts have the same 151 rows as before, and the database is built exactly like a new one | Passed |

**Not run:** updating the app, logging a workout and filling in the new forms on a real iPhone, with its on-screen keyboard. A screen reader. The setup steps on Windows or a Mac.

**Step 3 goes online, 29 December 2026.** On the real app and the real database, with four temporary accounts that were deleted afterwards.

| Check | Result |
| --- | --- |
| The live check: sign-ups are off, the security headers arrive, a workout gets through a lost connection, and only its owner can see it | Passed, 4 of 4 |
| By hand: the first real update. A phone was in the middle of a workout, with a set that was not uploaded and a half-typed value. It went on while the database changed, then got the new app, and nothing was lost. A phone without a workout got the "Update" button | Passed |
| By hand: a program is built, trained without a connection, and changed on the phone and on a computer. Finished workouts keep their loads, also when the program is deleted | Passed |
| By hand: the online database is built exactly like the tested one, and what was saved in it before is unchanged | Passed |
| By hand: the server logged no errors except the 12 forbidden requests that the live check makes on purpose | Passed |

**Steps 1 and 2 go online, 28 December 2026.** On the real app and the real database, with two temporary accounts that were deleted afterwards.

| Check | Result |
| --- | --- |
| The live check: sign-ups are off, the security headers arrive, a workout gets through a lost connection, and only its owner can see it | Passed, 4 of 4 |
| By hand: a visitor can read none of the 10 tables. Another person cannot see, download or change anything, or add to it | Passed |
| By hand: the app opens without signing in to Vercel, search engines are told to stay out, and signing out leaves nothing on the device | Passed |
| By hand: deleting the temporary accounts removed everything they had saved | Passed |

**On Ege's iPhone, 28 December 2026.** Adding the app to the Home Screen, signing in there and opening it in airplane mode worked without problems.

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
| 28 Dec 2026 | When two devices change a program, only values that contradict each other are asked about. For the order, supersets and weekdays the last change counts |
| 28 Dec 2026 | New weekdays count from the day they are chosen. Days that are over keep their plan |
| 28 Dec 2026 | Adding, moving, joining and removing exercises saves at once. Forms have a "Save" button and keep what was typed until then |
| 28 Dec 2026 | Every push checks the update from the version that is online |
| 29 Dec 2026 | Ege: Claude merges step 3 and puts it online |
| 31 Dec 2026 | The fields show the results of last time in grey, and nothing counts until it is ticked. When the plan asks for another load since then, the plan counts |
| 31 Dec 2026 | A rest is as long as the plan says, or else as long as last time, or else 2 minutes. A superset has one rest, the longest of its exercises. Changing it counts for this workout and not for the plan |
| 31 Dec 2026 | The rest timer disappears ten minutes after its end, because nobody is resting any more |
| 31 Dec 2026 | Planned sets that were not done stay in the history. Added ones that were not done disappear |
| 31 Dec 2026 | A blank workout is named after the time of day, for example "Evening workout" |
| 31 Dec 2026 | The sound is on at first and keeping the screen on is off, because it needs battery. Each device remembers its own choice |
| 31 Dec 2026 | When two devices change the rest timer, a rest time or a warm-up, the last change counts and nobody is asked |
| 31 Dec 2026 | Ege: Claude merges step 4 and puts it online |

## Changes to the brief from Ege

None yet.

## Owner feedback

- 28 December 2026: no problems on the iPhone. Step 3 can start.
- 29 December 2026: step 3 can go online.
- 31 December 2026: step 4 can start.
- 31 December 2026: step 4 can go online.

## Known issues

- **The end of a rest can only be heard while the app is open** and the phone is not on silent. A web app cannot do more, see the [plan](plan.md#what-a-phone-will-not-let-a-web-app-do).
- **Exercises held for a time and exercises with bands are missing.** A set has reps and a load in kilograms, which does not describe a plank or a band. The brief does not ask for them.
- **The very first visit needs a connection.** The app has to reach the device once. That takes a moment after the page is visible.
- **A choice between two versions waits on one device only.** It appears on the device whose change arrived second, and is not visible on the other one.
- **No way to reset a forgotten password.** It needs an email provider, which the plan has before Phase 4. Until then only an administrator can set a new one.
- **No automatic backups online.** The free Supabase plan has none and pauses after a week without use. The phone keeps its full copy either way.
