# Build plan

Written for Ege. "I" is the coding agent. What to build is in the [brief](../PACE_AND_PLATES.md). This file covers the order, the choices the brief leaves open and what I need from you. The technical design is in [architecture.md](architecture.md) and current status is in [progress.md](progress.md).

## The phases

Each phase ends with a demo and waits for your go-ahead.

| Phase | When it is done, you can |
| --- | --- |
| 1. Workout tracker | Spend a week at the gym logging only in this app |
| 2. Nutrition diary | Log a normal day of eating quickly |
| 3. Progress, seasons, recovery | See what is changing and the entries behind it |
| 4. The Club | Share chosen things with friends |
| 5. Advanced | Add planning, rescheduling, AI, deeper analytics and wearables, one at a time |

## Phase 1, in six steps

Each step leaves a working app you can try. I go from one step to the next without waiting for approval and send a short update with a screenshot after each.

### Step 1: First set

You sign in to a demo account on a phone-sized screen, start Upper Body A, log a set, refresh, resume, finish and see the set in history. This is the first runnable milestone in the brief.

- **Includes:** project setup and README, local database, sign-in and sign-out, Today, a basic workout screen, history, and automated checks on every change.
- **Check:** an automated run of that exact path at 360 and 390 px, and a second account that sees none of it.

### Step 2: No signal needed

You can open the app, refresh, log and finish with no connection. Everything uploads once when you are back online, and you can see whether a change is only on this phone, synced or failed. If two devices change the same set, you see both versions and choose.

- **Includes:** installable app with icons, offline start, retries, protection for unsynced changes when you sign out, and app updates that never interrupt a workout.
- **Check:** the offline part of your review demo with the server switched off, then two reconnects. The result must be one workout with exactly three sets.

This is the right moment to put the app on your phone, because phone-specific problems are cheap to fix here and expensive later.

### Step 3: Your programs

You build programs from an exercise library with search, variations, muscle groups, equipment and your own exercises. You set weekdays, order, sets, rep ranges, target load, rest, RPE or RIR, supersets and notes. Today shows what is planned.

- **Check:** editing a program leaves finished workouts unchanged, and past weeks keep the schedule they had at the time.

### Step 4: Fast between sets

You see last time's results for the same variation. Values are filled in but do not count until you tick them. You can add, skip and undo sets, log bodyweight and per-hand loads, work through supersets, and start a blank workout. The rest timer stays correct if you lock the phone, and you can choose to keep the screen on.

- **Check:** the next session shows 11/10/8 as the previous result, and the timer is still right after the app has been closed and reopened.

### Step 5: The rest of your week

You log basketball, running, cycling, walking, swimming, mobility, custom activities and your weight. A bike commute takes a couple of taps. Today shows your week. You can correct past entries, change units and time zone, and download your data.

- **Check:** a 30-minute basketball session and today's weight appear correctly, entries around midnight in Brussels and across clock changes stay on the right day, and the download contains only your data.

### Step 6: Ready for the gym

Your whole review demo runs automatically against the production version. I check both themes, small phones, desktop, long names, keyboard use and screen reader labels, test the setup instructions from scratch, and send you the phase report. Then you use the app for a week and note anything that annoys you.

**Not in Phase 1:** charts, personal records, nutrition, check-ins, photos and sharing.

## What I need from you

| When | What | Why |
| --- | --- | --- |
| After step 2 | Done on 28 December 2026: free Supabase and Vercel accounts, connected to Claude, and your OK to put the app online | Your phone needed a web address to open. Supabase stores the data and Vercel serves the app |
| After step 6 | A week of real use and your notes | This is the field test in the brief |
| Before Phase 4 | An email provider, probably a domain name, and a choice on backups | Friends need sign-in emails, and their data needs backups. This may cost money, so I will bring prices first |
| Phase 5 | An OpenAI key with a spending limit, possibly an Apple developer account | Only for the AI assistant and the native app |

The [free Supabase plan](https://supabase.com/pricing) makes no automatic backups and pauses after a week without use. Your phone keeps working if that happens and syncs once the project is resumed. Until Phase 4, your safety copy is the data download from step 5.

## Choices the brief leaves open

Tell me if you disagree with any of these.

1. **Your phone keeps a full copy of your data.** Every screen reads and writes on the phone first, then syncs. This makes logging instant and independent of gym signal. It costs more work in steps 1 and 2, but it is very hard to add later. Since step 2 you can refresh mid-workout, log, finish and reopen the app with its servers switched off, and nothing is lost. That is tested in desktop browsers. On your iPhone, opening the app without a connection works.
2. **I write a small sync layer instead of using a paid sync service.** That avoids another company and another bill. The tradeoff is that any sync bugs are mine, so this part gets the most tests. An upload that arrives twice still leaves one workout with three sets.
3. **Sign-in uses email and password, and sign-ups stay closed until Phase 4.** Sign-in links sent by email open in the iPhone's browser and not in the installed app.
4. **The Nutrition tab appears in Phase 2.** The brief asks for five tabs and also says to hide unfinished actions. Phase 1 shows Today, Training, + and Progress, where Progress holds only your weight log.
5. **Data download is part of step 5.** It is missing from the Phase 1 task list, but the brief requires it as each area ships.
6. **Stone and orange text is darker in the light theme.** On warm white the original shades measure 2.7:1 and 2.6:1, and readable text needs 4.5:1. The dark theme uses them unchanged. Lime is only ever a background with dark text in the light theme.
7. **This repository is public, so it never contains real data.** Code, tests and screenshots use invented people and workouts, and no keys. You can make it private at any time without changing the plan.

## What a phone will not let a web app do

- **The rest timer cannot alert you while the phone is locked.** That would need push notifications sent from a server, which Phase 1 leaves out. With the app open it shows that the rest is over and plays a sound, unless the iPhone is on silent. [iPhones do not allow web apps to vibrate](https://caniuse.com/vibration). You can choose to [keep the screen on](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/) during a workout, which needs iOS 18.4 or newer for an app on the Home Screen.
- **Uploads happen while the app is open.** If you finish without signal and close the app, the workout uploads the next time you open it with a connection.
- **On your iPhone, add the app to the Home Screen.** Safari can delete a website's saved data after about a week without use. [Home Screen apps are exempt](https://webkit.org/tracking-prevention/). No website can put itself there, so the app shows you the [three taps](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios). You sign in once more afterwards, because an app on the Home Screen [does not share its storage with Safari](https://bugs.webkit.org/show_bug.cgi?id=181849).
- **Apple Health is out of reach** until the native app in Phase 5.

## Phases 2 to 5

I plan each phase in detail when it starts. This is the order I expect, and what has to be settled first.

### Phase 2: Nutrition diary

**Order:** diary with your own foods and goals, then portions and units, then saved meals, recents, copy yesterday and recipes, then online search and barcodes. Shortcuts come before online search because repeating your usual breakfast saves the most time and depends on nobody else.

**Settle first:**

- [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) allows 10 searches a minute and blocks search-as-you-type. Your own foods will search instantly, and the online search runs only when you tap it.
- Its licence requires credit, and data combined with it must be open too. I will store it separately from your foods and from USDA data.
- iPhones have [no built-in barcode reader for web apps](https://caniuse.com/mdn-api_barcodedetector), so the app will include one.

### Phase 3: Progress, seasons and recovery

**Order:** weight, measurements and photos, then records and exercise history, then load suggestions, then check-ins and journal, then seasons, then the weekly review. The review comes last because it reads from all the others.

**Settle first:** how much secondary muscles count towards weekly sets, and which 1RM formula to use. I will show you both on your own logs before you choose.

### Phase 4: The Club

**Order:** groups and invitations, then sharing with a preview, then the feed, then challenges. A shared item is a separate copy with only the fields you picked, so friends never get access to your actual records.

**Settle before inviting anyone:**

- An email provider. [Supabase's built-in sender](https://supabase.com/docs/guides/auth/auth-smtp) only reaches the project's own team, at two messages an hour.
- Backups. The [free plan](https://supabase.com/pricing) has no automatic ones, and the paid plan is currently $25 a month.
- A tested way to restore a backup and to delete an account.

### Phase 5: Advanced capabilities

Five separate items in the brief's order: meal planning, adaptive scheduling, AI assistant, analytics, then wearables and a native app. Each starts with a check of cost and access, and the core app keeps working with all of them switched off.
