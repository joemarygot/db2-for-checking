# nCompass TV Dashboard

Angular 22 dashboard, UI-only. There is no backend and no identity provider: every `/api/*` call is answered in the browser from mock data.

## Prerequisites

- **Node.js** 22.x
- **npm** 10.x or higher
- `NPM_TOKEN` for the private `@ntv360` registry (see `.env.example` and `.npmrc`)

## Getting started

```bash
npm install
npm start
```

`npm start` runs `ng serve` on `http://localhost:7000`.

Sign in from the login screen by picking a demo role: Super Admin, Admin, Dealer or Dealer Admin.

## Scripts

| Command                 | Description                         |
| ----------------------- | ----------------------------------- |
| `npm start`             | Serve the app with `ng serve`       |
| `npm run build`         | Production build                    |
| `npm test`              | Run the Vitest suite                |
| `npm run pretty`        | Format with Prettier                |
| `npm run inject:testid` | Inject `data-testid` into templates |

Run a single spec with `npx ng test --watch=false --include=<path/to/x.spec.ts>`.

## How the mock layer works

All of it lives in `src/app/core/mocks/`.

| File                          | Role                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `mock-backend.interceptor.ts` | HTTP interceptor registered in `app.config.ts`; answers `/api/*` and known third-party hosts |
| `mock-fetch.ts`               | Same routes for native `fetch` calls, installed in `main.ts`                                 |
| `mock-backend.handler.ts`     | Route matching shared by the interceptor and the fetch shim                                  |
| `mock-backend.util.ts`        | `query()` (filters, search, sort, pagination), `createStore()`, envelopes                    |
| `mock-routes.ts`              | Ordered list of every route; first match wins                                                |
| `*.mock.ts`                   | Data and routes per domain: devices, people, playlists, media, misc, external                |
| `auth.mock.ts`                | Demo users and the login role options                                                        |
| `mock-filestack.ts`           | In-memory stand-in for Filestack uploads                                                     |

Data lives in memory, so create, update and delete calls work until the page is reloaded.

To add an endpoint, add a route to the matching `*.mock.ts` file. Put specific paths before `/:id` paths. A request with no matching route gets an empty list (GET) or an empty object.

## Project layout

```
src/app/
  core/       guards, services, dto, interfaces, mocks
  features/   one folder per route domain
  shared/     reusable components, directives, pipes, utils
  layout/     main layout, navbar, sub-navbar
```

Coding conventions are in `.claude/CLAUDE.md` and `docs/FRONTEND_CODING_STANDARDS.md`.

Designers and design handoffs: start at [docs/ui-ux/README.md](docs/ui-ux/README.md).

## Known limits of the demo build

- Data resets on reload.
- Cross-domain ids in the mock data are not fully aligned (for example a dealer id in one file may not exist in another).
- Exports (XLSX, CSV) return a placeholder file.
- The chatbot returns one canned reply.
- Thumbnails and uploads use object URLs and public placeholder images.
