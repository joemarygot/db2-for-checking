# Architecture

How the nCompass TV dashboard is put together: the Angular app, the Express BFF that sits in front of it, how requests and auth flow, and how it ships.

For coding conventions see [FRONTEND_CODING_STANDARDS.md](./FRONTEND_CODING_STANDARDS.md) and [../.claude/CLAUDE.md](../.claude/CLAUDE.md). For the history of removing SSR see [removing-ssr.md](./removing-ssr.md).

## System overview

```
Browser ──► Angular SPA (static files, client-rendered)
   │
   └── /api/* ──► Express BFF ──► nCompass backend (AWS API)
                     │
                     ├──► Auth0 (login, logout, token exchange)
                     ├──► Filestack (upload sessions, video conversion)
                     ├──► Google Maps, AI image generation and moderation
                     └──► Realtime WebSocket gateway (URL handed out to signed-in users)
```

- **UI**: a client-rendered Angular 22 app. Angular never runs on the server. The app only calls `/api/...` on its own origin.
- **BFF** (backend for frontend): a plain Express 5 app in `src/server/`. It holds every secret, owns the auth/session cookies, answers a few BFF-only routes, and proxies every other `/api` call to the backend. In production it also serves the built Angular files.
- **One deployable**: the browser build and the bundled server sit side by side in `dist/ncompasstv-dashboard/{browser,server}`. One Node process (App Runner) or one AWS Lambda serves both.
- **Boundary rule**: the Angular app never imports from `src/server`, and the BFF never imports from `src/app`.

## Repository layout

```
src/
  main.ts                 bootstrapApplication only
  app/                    Angular app
    core/                 app-wide infrastructure
    features/             one folder per route domain
    shared/               reusable UI, directives, pipes, utils, constants
    layout/               shells: public, authenticated, main-layout
  server/                 BFF (Node/Express)
    main.ts               local entry, app.listen(PORT)
    lambda.ts             AWS Lambda entry, wraps app with serverless-express
    app.ts                middleware, BFF routes, /api proxy, static files, SPA fallback
    config/               environment.config.ts (env vars, fallbacks in non-prod)
    middleware/           origin.middleware.ts, session.middleware.ts
    services/             http-client.service.ts, thumbnail.service.ts
    utils/                auth transaction, cookies, headers, filestack tasks, binary responses
proxy.conf.json           ng serve forwards /api to http://localhost:4000
terraform/                App Runner module + development / production environments
tools/, scripts/          test dashboard reporter, testid injector, build-server.mjs, helpers
```

Path aliases: `@core`, `@features`, `@shared`, `@layouts`, `@env`. Use them instead of relative paths across modules.

## Angular app

### Bootstrap

`src/app/app.config.ts` provides:

- zoneless change detection (`provideZonelessChangeDetection()`); components default to `OnPush`
- the router with `withComponentInputBinding()`
- `HttpClient` with `withFetch()`, the functional `authInterceptor`, and DI-based interceptors

### Layers

| Layer | Contents | Depends on |
| --- | --- | --- |
| `core/` | services (one folder per API domain), guards, the auth interceptor, DTOs, interfaces | `shared/` |
| `shared/` | components, directives, pipes, utils, constants, validators | nothing app-specific |
| `features/` | route-level pages and their sub-components, interfaces, constants | `core/`, `shared/` |
| `layout/` | `public`, `authenticated` and `main-layout` shells, sub-navbar, navbar | `core/`, `shared/` |

Features: dashboard, dealers, hosts, licenses, screens, advertisers, installations, locator, activity-logs, templates, channels, channel-library, media-library, playlists, users, auth.

A feature page is a `*.component.{ts,html,scss,spec.ts}` set. Sub-views live in `tabs/<tab>/` or `components/<sub>/`. Each feature carries its own `interfaces/`, `constants/` and `components/`, with a local barrel `index.ts`.

### Routing

Defined in `src/app/app.routes.ts`.

- Public routes: `/login` (guarded by `guestGuard`), `/auth` (Auth0 callback), `/block`.
- Create wizards sit at the top level behind `authGuard` (`users/create`, `hosts/create`).
- Everything else is a child of `MainLayoutComponent`, which is the authenticated shell. Each domain follows `'' → list`, `':id' → single view`, plus `create` where it exists.
- `canMatch` guards (`authGuard`, `guestGuard`, `dealerRestrictionGuard`, `superAdminOnlyGuard`) gate access by role. Dealers and Dealer Admins are redirected to `/dashboard` from user management and creation flows.
- `canDeactivate` (`canDeactivateGuard`) protects unsaved wizards and editors.

### State and data flow

- Signals first. RxJS only for HTTP and time-based streams (`combineLatest`, `switchMap`, `debounceTime`).
- Pages hold inputs as signals (`searchTerm`, filters, date range, refresh trigger), convert them with `toObservable`, feed a service `getXStream({...})` method, and subscribe once with `takeUntilDestroyed`.
- Services in `core/services/<entity>/` wrap `HttpClient`, call BFF paths only (`/api/...`), and cache GETs through `SharedService.getCached`. Mutations clear the cache.
- `MainLayoutStore` is a static signal holder for the sub-navbar breadcrumb. `SubNavbarService` projects page-specific content into the sub-navbar.

### Real time

`SocketService` (video conversion updates) asks `RealtimeConnectionService` for the gateway URL each time it opens a socket. The URL comes from `GET /api/realtime/connection`, which the BFF only serves to signed-in users, so the address is not part of any static config.

### UI kit

`@ntv360/component-pantry` provides base components (`ntv-button`, `ntv-dropdown`, `ntv-popover`, `ntv-tabs`, date range picker and others). Domain wrappers in `shared/components/` use the `app-` prefix. Styling is Tailwind with `@apply` inside BEM SCSS blocks. Charts use ApexCharts. Maps use Leaflet and Google Maps.

## BFF

### Request pipeline (`src/server/app.ts`)

Middleware order matters. It runs top to bottom:

1. `helmet`: CSP (currently report-only), HSTS, frame-ancestors none, nosniff, referrer policy. A `Permissions-Policy` header is added after it.
2. `compression`, `express.json`, `express.urlencoded`.
3. Static files from `browser/` with a one-year cache, when the browser build exists. `index.html` is never served from here.
4. `GET /health` for App Runner and monitoring.
5. BFF-owned routes (see below).
6. `app.use('/api', auth0Cors, validateOrigin, proxyHandler)`: every other `/api` call goes to the backend.
7. SPA fallback: any other `GET` returns `index.html` with `no-cache`, so the Angular router resolves the route.
8. Final 404.

Under `ng serve` there is no browser build, so steps 3 and 7 are skipped and the BFF answers only `/api`.

### BFF-owned routes

| Route | Purpose | Guard |
| --- | --- | --- |
| `GET /api/auth/session-status` | cheap session check | `validateOrigin` |
| `GET /api/auth/authorize` | build the Auth0 authorize redirect, keep the OAuth transaction in a cookie | none |
| `POST /api/auth/login` | finish login, exchange the code, set session cookies | `validateOrigin` |
| `GET /api/auth/end-session` | end the Auth0 SSO session | none |
| `GET /api/realtime/connection` | WebSocket gateway URL | origin + session |
| `GET /api/maps/script` | Google Maps script | none |
| `GET /api/showcase` | showcase content | none |
| `POST /api/ai/imagen`, `/api/ai/moderate` | image generation and moderation | origin |
| `POST /api/chatbot` | support chatbot | origin + session |
| `GET /api/timezone-lookup` | timezone lookup | origin + session |
| `GET /api/filestack/upload-session` | signed upload session | origin + session |
| `POST /api/filestack/video-convert`, `GET /api/filestack/video-status` | video conversion tasks | origin + session |
| `GET /api/media/thumbnail` | thumbnail generation with `sharp` | none |

### Middleware

- `validateOrigin`: checks the `Origin` header against `ALLOWED_ORIGIN`. It trusts a header that non-browser callers can fake, so it is not authentication.
- `requireSession`: asks the backend's `/api/auth/validate` with the browser's cookies. Use it on BFF-owned routes that never reach the backend themselves.
- `auth0Cors`: answers the Auth0 hosted login page's preflight before `validateOrigin` would reject it.

### Configuration

`config/environment.config.ts` reads environment variables: `AWS_API_URL`, `AWS_API_TIMEOUT`, `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_AUDIENCE`, `ALLOWED_ORIGIN`, S3 settings, `PORT` (default 4000), `NODE_ENV`, `ENABLE_LOGGING`. Outside production, missing values fall back to dev placeholders with a warning. In production they are required.

## Authentication

1. The login page calls `GET /api/auth/authorize`. The BFF builds the Auth0 URL and stores the OAuth transaction (state) in a cookie.
2. Auth0 redirects to `/auth` (`CallbackComponent`). The app posts the result to `POST /api/auth/login`. The BFF checks the transaction, exchanges the code with the backend, and rewrites `Set-Cookie` headers for the session cookie domain.
3. The browser then holds only HTTP cookies. No tokens live in the Angular app. User traits are kept in `sessionStorage` (`ntv_user_traits`).
4. `authGuard` / `guestGuard` use `AuthService` to gate routes. `AuthService.verifyAuthWithBackend()` validates the session with the backend.
5. `authInterceptor` watches for `401` on `/api/*`. It re-validates the session before acting, because a single endpoint can return 401 for resource-specific reasons. Only if validation confirms the session is gone does it clear local state, call the BFF logout, and show the session-expired modal. `403` never triggers logout. Auth endpoints themselves are bypassed to avoid loops.
6. Logout clears cookies, local state, and the Auth0 SSO session through `GET /api/auth/end-session`.

See [authentication-flow-analysis.md](./authentication-flow-analysis.md) for more detail.

## Build and run

| Command | What it does |
| --- | --- |
| `npm start` | runs `ng serve` (UI) and `tsx watch src/server/main.ts` (BFF) together |
| `npm run build` | Angular build, then `postbuild` runs `build:bff` |
| `npm run build:bff` | `tsc -p tsconfig.server.json` (type check only), then `scripts/build-server.mjs` (esbuild bundle) |
| `npm run serve` | `node dist/ncompasstv-dashboard/server/server.mjs` |
| `npm test` | Vitest through `@angular/build:unit-test`, ChromiumHeadless |

In development `ng serve` uses `proxy.conf.json` to forward `/api` to the BFF on port 4000.

## Deployment

- **Container**: the `Dockerfile` is a two-stage build (node:22-alpine). The build stage runs `npm run build -- --configuration ${BUILD_CONFIG}` with memory caps for small runners. The runtime stage runs the bundled server under `dumb-init`.
- **AWS App Runner**: `apprunner.yaml` runs `node dist/ncompasstv-dashboard/server/server.mjs` on port 4000. Environment variables are set in the App Runner console.
- **AWS Lambda**: `src/server/lambda.ts` exports a `handler` that wraps the same Express app. It rewrites the `host` header from `ALLOWED_ORIGIN` and marks compressed or binary responses so gzipped bundles are not corrupted.
- **Infrastructure**: Terraform in `terraform/` (`modules/app-runner`, `environments/development`, `environments/production`). See [DEPLOYMENT.md](./DEPLOYMENT.md) and [TERRAFORM-DEPLOYMENT.md](./TERRAFORM-DEPLOYMENT.md).

## Quality gates

- Husky `pre-commit` and `pre-push` hooks require a fresh `/uac-test:run` marker (`.uac-test/last-run`). See section 11 of `.claude/CLAUDE.md`.
- `commitlint` enforces commit message format.
- Prettier formats with `prettier-plugin-organize-imports`. `npm run pretty` formats the whole repo.
- `npm run audit:ci` runs `npm audit --audit-level=high`. `npm run test:headers` checks the security headers.
