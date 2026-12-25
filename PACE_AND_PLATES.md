# Pace & Plates
## Implementation brief for the coding agent · v1.0

**Owner:** Ege, product direction and acceptance. **Agent:** engineering, UX implementation, testing, debugging, documentation and demonstrations.

Build a personal, performance-oriented fitness companion for strength training, basketball, cycling and nutrition. Friends can join private circles later. Users control their programs and targets. Coaching is optional and grows out of reliable logs.

Every visit should answer at least one question. What do I do today? How am I eating relative to my plan? Am I progressing? What might I adjust?

## Start here

Read this whole brief, repository instructions and any existing progress log. Inspect the working tree before changing it. Preserve unrelated work. If starting fresh, begin Phase 1. If resuming, verify the last working flow and continue the first unfinished task in the authorized phase. Do not regenerate the project on each run.

1. State the immediate deliverable and how you will verify it. Then implement it. A plan alone is insufficient.
2. Work in small, runnable increments spanning UI, persistence and tests. Make routine engineering decisions independently. Explain consequential tradeoffs in everyday language. Never ask Ege to write code, run migrations or debug your work.
3. Maintain `docs/progress.md` in the project. Track current phase, completed task IDs, tests and results, owner feedback, decisions, known issues and the next precise task. Keep this brief as the baseline. Record explicit changes from Ege separately.
4. Work through the current phase without stopping for routine approvals. At each phase boundary provide a working demo and the review described below. Wait for Ege's go-ahead before starting the next phase unless he explicitly authorizes several phases.
5. If credentials or device access are missing, continue with local services or labeled fixtures and finish independent work. Report the exact unverified behavior. Never present a simulation as a live integration. Get permission before spending money, publishing, sending invitations to real people or making destructive production changes.

**First runnable milestone:** Open Today on a phone-sized screen, start a seeded workout, log a set, refresh, resume, finish and see the set in history. Build this path early, before polishing charts or expanding the exercise catalog.

## Product and interface

Use a mobile-first installable web app with a comfortable desktop layout. Design for one-handed use between sets and quick meal entry. Aim for restrained sports editorial typography, generous spacing and clear numbers. Use realistic fictional records only in an explicit demo environment. Real accounts start empty with a useful first action.

| Surface | Primary job |
| --- | --- |
| Today | Show the local date, season week, planned training, weekly activity, nutrition remaining, weight trend, check-in and recent records as each becomes available. Resume an active session above all other actions. |
| Training | Programs, scheduled sessions, active workout, other activities and history |
| Central + | Open a quick action sheet for food, workout, weight, activity, water and journal as available |
| Nutrition | Daily diary, target progress, saved meals, recipes and later planning |
| Progress | Trends, measurements, personal records, season reports and journal |
| Profile | Preferences, units, privacy, export and later The Club |

Use the first five entries as bottom navigation. Hide unfinished actions. Make missing data distinct from zero. Avoid guilt-based copy, punitive streaks and decorative dashboards that bury the next action.

- Light and dark themes. Charcoal #171918, warm white #F5F4EE, forest #245744, electric lime #C9F560 and burnt orange #E97945. Stone #929790 for secondary details where contrast permits. Use dark text on lime.
- Space Grotesk or Manrope for headings, Inter or Geist for body, tabular numerals for stats. Label charts and provide text equivalents. Use large tap targets, visible focus, accessible labels, keyboard navigation and reduced motion. Never rely on colour alone.
- Verify narrow phones at 360 and 390 px, desktop, both themes, long food names, on-screen keyboard, loading, empty, error and offline states. Keep bottom actions clear of device safe areas.

## Engineering baseline

Use one TypeScript application. Prefer Next.js App Router, Tailwind CSS, shadcn/ui, Supabase PostgreSQL/Auth/Storage, Zod, TanStack Query, Dexie over IndexedDB, Recharts, Vitest and Playwright. Target Vercel deployment. Introduce dependencies as needed. Use compatible stable versions, commit the lockfile and document the runtime. Respect compatible existing project conventions. Keep business calculations in pure tested modules, separate from screens, network calls and model prompts.

- Provide a README with exact install, local database, migration, seed, dev, test, production build and preview commands. Supply a safe environment example, reproducible migrations, synthetic fixtures and continuous integration. Verify setup against a clean local database.
- Use authenticated owner IDs, foreign keys, constraints, indexes for owner/date and row-level security on every exposed user table. Test reads and writes with two independent users, including child records. Keep privileged keys server-side. Never log sensitive payloads. Scope local caches by account and clear private views on logout. Protect unsynced work before clearing it.
- Store timestamps as instants plus the intended local calendar date and IANA time zone for diary grouping. Default to device zone and metric units, allow changes. Use Monday-based weeks. Test Brussels midnight and daylight saving transitions. Historical entries must stay on the day logged.
- Separate templates from actual records. Snapshot performed prescriptions, food values and recipe portions. Version targets by effective date. Keep precise canonical quantities and round at display time. Editing a template, meal or target must never silently rewrite history.
- Provide personal data export as each domain ships, in structured JSON or CSV. Exclude other people's data and credentials. Use private storage for photos and short-lived authorized access. Document data removal and backup/restore before inviting friends.
- Build only the current phase's schema. Keep external data providers behind small adapters. No microservices, billing, public profiles, global leaderboards, exercise video library or image-based calorie guessing in this roadmap.

## Phase 1 — Personal workout tracker

**Outcome:** Ege can spend a week at the gym using this app alone for logging.

- [ ] **1.1 Foundation.** Set up the app, database, sign-in and sign-out, profile, units, timezone, Today, navigation, manifest, icons and offline app shell. Provide a repeatable local demo account setup.
- [ ] **1.2 Training plans.** Create an exercise library with search, variations, muscle groups, equipment and custom entries. Build editable programs with scheduled weekdays, ordered exercises, sets, rep ranges, target load, rest, optional RPE or RIR, supersets and notes. Support unscheduled sessions.
- [ ] **1.3 Live logging.** Start a session from a template or blank. Show the previous completed performance for the same variation. Prefill editable values without counting them as completed. Make completing, undoing, adding and skipping sets easy. Handle bodyweight and per-dumbbell loads explicitly. Start a skippable rest timer from a stored deadline so locking the phone cannot reset it.
- [ ] **1.4 Durability.** Save edits locally before showing them as saved. Persist session, set IDs, completion state, timer deadline and pending mutations transactionally. Retry on reconnect and app reopen. Use stable operation IDs and database uniqueness to prevent duplicate sets or finishes. Show pending, synced and failed status. Preserve both versions on conflicting edits and offer resolution. Never discard drafts during an update.
- [ ] **1.5 History.** Finish, resume or explicitly discard a workout. Show history, corrections, basic weight logging and weekly activity on Today. Record basketball, running, cycling, walking, swimming, mobility and custom activities with duration, optional distance and notes. Support quick logging of a bike commute.
- [ ] **1.6 Field test.** Exercise the production build on a mobile viewport and test installation where supported. Document any real-device checks still outstanding.

**Review demo:** Start Upper Body A. Log incline dumbbell press at 24 kg per hand for 11 and 10 reps. Go offline, refresh, complete 8 reps and finish. Reconnect twice. Verify one completed workout with exactly three sets. Start the next session and show 11/10/8 as previous results. Edit the template and confirm the old session is unchanged. Record a 30-minute basketball session and today's weight. Sign in as a second user and confirm no private data appears.

**Owner question:** Could you comfortably log your next gym session with one hand? Record any friction after a week of use. Keep field feedback separate from automated test results.

## Phase 2 — Nutrition diary

**Outcome:** Logging an ordinary day of eating is quick, including repeated meals and unfamiliar products.

- [ ] **2.1 Diary.** Add user-entered calorie, protein, carbohydrate, fat and water goals. Support breakfast, lunch, dinner, snacks, supplements and water. Show totals, remaining or over-target values, and unset targets. Never use example numbers as personal prescriptions.
- [ ] **2.2 Foods.** Implement manual entry first. Add search and barcode lookup, prioritizing Belgian and European products through Open Food Facts. Evaluate USDA FoodData Central for generic foods. Verify provider terms, attribution, coverage and limits before integration. Keep source, barcode and nutrient basis. Allow corrections as private foods. Support camera denial, typed barcodes, unknown products and provider outages.
- [ ] **2.3 Portions.** Handle grams, millilitres, servings, raw/cooked distinctions and estimated restaurant meals. Convert only with a known basis. Never equate grams and millilitres automatically. Missing nutrient values stay unknown and incomplete totals are flagged.
- [ ] **2.4 Shortcuts.** Add favourites, recent foods, one-tap saved meals, adjustable portions, ingredient swaps, batch recipes by serving count or final yield, and copy yesterday with preview. Save diary snapshots. Integrate Today and quick actions.

**Review demo:** A synthetic food has 200 kcal and 10 g protein per 100 g. Log 150 g and verify 300 kcal and 15 g protein. Split a 1,200 kcal recipe into four servings, log two and verify the combined day shows 900 kcal. Change the recipe tomorrow and confirm yesterday remains 900. Copy breakfast, edit the copy, delete it and verify totals. Demonstrate a failed barcode lookup and a successful manual fallback.

**Owner question:** Can you repeat your usual breakfast in one tap and adjust an office lunch without rebuilding it?

## Phase 3 — Progress, seasons and recovery

**Outcome:** Show useful changes over time and the evidence behind every suggestion.

- [ ] **3.1 Trends.** Add weight, waist, other measurements, optional self-entered body fat and private progress photos. For a seven-day weight trend average daily means within seven calendar days, skip missing days and show coverage. Plot nutrition averages and target adherence against effective targets. Distinguish incomplete diaries from confirmed days.
- [ ] **3.2 Performance.** Add personal records, exercise history, training frequency, volume, weekly sets by muscle group and estimated 1RM. Document load conventions, warm-up exclusions, muscle attribution and formula limits. Compare like variations only. Label estimates. Recompute affected summaries after corrections.
- [ ] **3.3 Seasons.** Support dated blocks with goal, baseline, targets, planned frequency, weekly position and closing review. Include recomposition, lean bulk, maintenance, running preparation, strength, return to training and custom goals. Keep past seasons available.
- [ ] **3.4 Recovery.** Add a short optional check-in with sleep hours, sleep quality, energy, soreness and stress on labeled 1–5 scales, plus notes. Add journal entries and optional habit tracking such as creatine or mobility.
- [ ] **3.5 Weekly review.** Compare completed versus planned sessions, activity mix, nutrition, weight, waist, performance and fatigue with the prior week. Link conclusions to underlying entries. Use templates and deterministic calculations. Display gaps and sample sizes. Never infer causation from a correlation.
- [ ] **3.6 Progression.** Suggest considering a load increase when all prescribed working sets reach the top of the range at the same load for two consecutive comparable sessions. Explain the evidence. Allow dismissal. Never modify a plan automatically.

**Review demo:** Seed two weeks including a missing weigh-in, a changed nutrition target and two sessions of 3 × 8–12 at the same load. A 12/12/11 session must block the suggestion. Correct it to 12/12/12 alongside another qualifying session and verify the suggestion appears. Show a stable weight trend beside a falling waist measurement without claiming a body composition change. Verify another account cannot retrieve a photo.

**Owner question:** What did the report help you notice, and can you trace it back to your logs?

## Phase 4 — The Club

**Outcome:** Friends can encourage each other while retaining control of their records.

- [ ] **4.1 Circles.** Implement private groups, roles, expiring revocable invitations, joining, leaving and removal. Use test users for demonstrations.
- [ ] **4.2 Sharing.** Offer explicit audience selection and preview for workout completions, milestones, personal records, distances, recipes and program copies. Keep raw logs, weight, photos, measurements, calories, check-ins and journal private by default. Share only allowed fields. Do not grant group access to underlying personal tables.
- [ ] **4.3 Feed and challenges.** Add a group feed, opt-in consistency challenges, shared programs and collective distances. Handle corrections and duplicate sync events. Exclude weight-loss rankings. Support unsharing and enforce membership at read time.

**Review demo:** Use an owner, a member and an outsider. Share one workout and a recipe. Confirm only the selected summaries appear. Check direct access as the outsider, revoke the invitation, remove the member and verify access is lost on refresh and through direct requests. Explain that previously downloaded copies cannot be recalled.

**Owner question:** Is it obvious who sees each item before you share it?

## Phase 5 — Advanced capabilities

Deliver each item independently, in the order below unless Ege reprioritizes. Preserve the core experience with all integrations switched off.

- [ ] **5.1 Planning.** Separate planned meals from consumed entries. Generate a consolidated shopping list using compatible units. Confirming a meal twice must create only one diary entry.
- [ ] **5.2 Adaptive scheduling.** Preview alternatives after missed workouts or extra basketball. Consider rest, muscle overlap, available time and locked days. Apply only on confirmation and support undo. Test a week with no feasible slot.
- [ ] **5.3 AI assistant.** Use the OpenAI API server-side with opt-in, scoped read tools for summaries, sessions, recipes and seasons. Calculate numbers in application code. Minimize transmitted data, exclude photos and private notes by default, treat retrieved text as data, and require confirmation for writes. Explain uncertainty and avoid diagnosis. Test insufficient data, tool failure and an unauthorized request. Demonstrate a 35-minute version of a workout without changing the saved program.
- [ ] **5.4 Advanced analytics.** Compare seasons and explore sleep, nutrition, workload and performance with matched dates, visible sample sizes and limitations. Demonstrate sparse and complete histories.
- [ ] **5.5 Wearables and native client.** Verify platform access, permissions, costs and device requirements first. Implement a bounded sync pilot with provenance, duplicate prevention, disconnect and revocation tests. Reuse domain logic and backend policies for a native client. Demonstrate one complete workout across web and native without duplicates. Document any physical-device or distribution dependencies.

**Owner question:** Which new capability actually saves time or improves a decision?

## Release checklist and handoff

For each phase, run lint, type checks, unit tests, database policy tests, relevant end-to-end flows and a production build. Test migrations on an empty database and an upgrade from the previous release. Run earlier critical flows again. Inspect the rendered interface. Fix regressions before declaring readiness. Never mark an unrun check as passing.

Give Ege a short report in this format:

> **Ready to try** — Working preview or running local URL, sign-in method and what changed.  
> **Try this** — Three to five plain-language steps with expected results. Include a mobile screenshot when available.  
> **Verified** — Actual checks run, results and any device or provider limitations.  
> **Open issues** — Known defects, privacy implications, costs or decisions that need attention.  
> **Next** — Current phase status, the next task and one focused review question.

A phase is ready for review when its core flow works with persisted data, the demo passes, and outstanding limitations are explicit. Record owner acceptance separately. If interrupted, leave a runnable state where possible and update the progress log so the next coding agent can resume without the original chat.
