# Pace & Plates

A personal fitness companion for Ege, who owns the product, will use it on an iPhone and does not write code. Explain results in plain language, and never ask Ege to run commands, apply migrations or debug.

## Read first

1. `docs/progress.md`: where things stand and the next task. Update it when a step ends.
2. `docs/plan.md`: the order of work and the choices already made.
3. `docs/architecture.md`: the rules every change keeps.
4. `PACE_AND_PLATES.md`: the brief, including the format for handing over a step. Never edit it. Changes from Ege go into `docs/progress.md`.

`README.md` has the commands. Before a push, run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db` and `npm run test:e2e`.

The installed Next.js version comes with its own documentation in `node_modules/next/dist/docs`. Read the relevant page before using something new.

## Always

- The repository is public. Use invented data only, and keep keys, email addresses and real training out of code, tests, screenshots and CI.
- Ask Ege before anything that costs money, puts something online, contacts a person or destroys data.
- Merging into `main` puts a version online, so only Ege merges. Follow [Releases](docs/architecture.md#releases) first.
- The online database is for Ege's real training. Look at a person's rows there only when Ege asks, and never copy them anywhere. Test there with a temporary account, and delete it afterwards.
- Build only what the current phase needs. Hide what is not finished.
- Report checks that did not run as not run.

## In the cloud environment

- Start Docker with `dockerd` in the background. It is installed but not running.
- Set `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` before `npm run db:start`. The network settings block the default image registries.
- Node 24 is in `/opt/node24/bin`. The default `node` is older.
- Chromium is installed for the pinned Playwright version. Do not install browsers. WebKit runs only on GitHub.
- `npm run test:live` needs `NODE_USE_ENV_PROXY=1`, and network access to the addresses of the app and its database. The environment `pace-and-plates` has that access.
