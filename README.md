# Pace & Plates

A personal training log for the gym. It runs in the browser of a phone, saves every set on the device first and syncs it afterwards.

It is being built in phases. What works today is in [docs/progress.md](docs/progress.md), and what comes next is in [docs/plan.md](docs/plan.md).

## Run it on your computer

You need [Node 24](https://nodejs.org) and [Docker](https://docs.docker.com/get-started/get-docker/), which runs the database.

```bash
npm ci
cp .env.example .env.local
npm run db:start
npm run db:demo
npm run dev
```

Open http://localhost:3000 and sign in as one of the invented people. Robin has a program and a few past workouts. Sam starts with an empty account.

The first `db:start` downloads the database and takes a few minutes. It also applies all migrations. `npm run db:stop` stops the database and keeps what is in it.

## The production version

```bash
npm run build
npm run start
```

It opens on the same address as the development version, so run one at a time. The browser stores the production version so that it opens without a connection. The first page of the development version removes it again.

## Checks

| Command             | What it checks                                                      | Needs                                                          |
| ------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| `npm run lint`      | Code rules and formatting. `npm run format` fixes the formatting    |                                                                |
| `npm run typecheck` | Types                                                               |                                                                |
| `npm test`          | Workout rules, calendar, device storage and sync logic              |                                                                |
| `npm run test:db`   | Privacy between accounts, uploads and conflicts                     | `npm run db:start`                                             |
| `npm run test:e2e`  | The app in a browser at three screen sizes, also without its server | `npm run db:start`, and once `npx playwright install chromium` |

GitHub runs all of them on every push, and the browser tests also in WebKit, the engine behind Safari. The tests create their own accounts and delete them again.

Two more belong to [releases](docs/architecture.md#releases). `npm run test:update` replaces the version that is online by this one in the middle of a workout, which GitHub also does on every push. `npm run test:live` checks the app at its real address.

`test:e2e` makes a new production build without the demo accounts. Run `npm run build` again before you use `npm run start`.

## Change the database

1. Create a file with `npx supabase migration new short_description` and write the change in it.
2. Apply it with `npm run db:reset`. This empties the local database, runs every migration and creates the demo accounts again. Sign out of the app and in again afterwards.
3. Update the types with `npm run db:types`.
4. Run `npm run test:db`.
5. Before it goes online, follow [Releases](docs/architecture.md#releases).

[docs/architecture.md](docs/architecture.md#adding-a-table) lists what a table with personal data needs. `npm run db:demo` on its own puts the demo accounts back to how they started.

## Change the icon

Edit `src/app/icon.svg` and build again. The icons for browsers, for Android and for the iPhone's Home Screen are made from it.

## Settings

`.env.example` contains everything needed on your own computer and no secrets.

| Name                                   | Meaning                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Address of the database                                                             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key of the app. Access rules in the database decide what each person can see |
| `SHOW_DEMO_ACCOUNTS`                   | `true` shows the demo accounts on the sign-in page. Leave it out online             |

They are read when the app is built, so build again after a change. A build without the first two stops.

## How it goes online

Vercel builds `main` and serves it, so merging a pull request puts it online. Other branches are never built there. A change to the database goes online before the app that needs it. [Releases](docs/architecture.md#releases) has the order and the reasons.

## Documents

- [PACE_AND_PLATES.md](PACE_AND_PLATES.md): what to build, written by the owner
- [docs/plan.md](docs/plan.md): in which order, and the choices made
- [docs/architecture.md](docs/architecture.md): how it works inside
- [docs/progress.md](docs/progress.md): what is done, which checks ran and what is known to be missing
