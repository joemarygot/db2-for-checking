# Plan: UI-only branch (no Auth0, no backend)

Branch: `forgejo-github-sync-ui-only`. Status: in progress. All three commits done locally. Nothing pushed.

## Findings

- **Auth0**: `provideAuth0` in `app.config.ts`, bootstrapped in `main.ts`. `AuthService` (~700 lines) wraps Auth0 plus BFF session calls. Also touched: `callback.component`, `login.component`, `block.component`, `auth.interceptor`, `guest-guard`, `users.service`, `channels-role.service`, `auth-loader`.
- **BFF**: Express 5 server in `src/server/` (app, lambda, http-client, thumbnail, auth types). `npm start` runs it, `proxy.conf.json` points `/api` at it.
- **Backend calls**: about 43 services in `core/services/*` use `HttpClient` against `/api/*`. Some also use WebSockets (`socket.service`, `player-events-socket.service`), Filestack, and SerpAPI.
- **Infra and deploy files**: `terraform/`, `terraform-preview/`, `lambda.mjs`, `apprunner.yaml`, `Dockerfile`, `.forgejo` and `.github` workflows, and many deployment docs. These carry Auth0 and backend env vars.

## Design decisions

1. **Mock at the HTTP layer (changed from the first draft).** One functional interceptor, `src/app/core/mocks/mock-backend.interceptor.ts`, answers every `/api/*` call and the third-party hosts (chat webhook, TimezoneDB) from route tables. Services, components and templates stay untouched, which avoids hand-editing about 16k lines of service code.
2. **Mock auth.** `AuthService` keeps its public API (signals, `getUserTraits`, `isAuthenticated`, and so on). It is backed by a fixed mock Super Admin user. Login becomes a button that sets that user in `sessionStorage`. Impersonation keeps working on mock data.
3. **Mock data lives in** `src/app/core/mocks/<entity>.mock.ts`. Existing interfaces and DTOs are reused, so the data is type-checked.
4. **List services** honor `page`, `limit`, search and filters in memory, so tables, pagination and filters still work.
5. **Mutations** (create, update, delete) update an in-memory store and return success. State resets on reload.

## Decisions taken (defaults from the plan, applied unless told otherwise)

- BFF, infra and CI files: **delete** `src/server`, `lambda.mjs`, `terraform*`, `apprunner.yaml` and the deploy workflows. If this branch is also used for deploys, the preview workflow should be kept instead.
- Login screen with a role picker (Super Admin, Admin, Dealer, Dealer Admin): **kept**.
- WebSockets, Filestack uploads: **stubbed**. SerpAPI is mocked through the interceptor. The mock `/api/config` returns an empty `wsUrl`, so sockets never connect.

## Checklist

### Phase 0: Baseline

- [x] Run `npx ng build` on the current branch to record the baseline. (Dependencies installed with `npm ci`; build passes after commit 1.)
- [x] Inventory every `/api/` call and every service method used by components.
- [x] List the data shapes needed per entity.

### Phase 1: Mock data layer

- [x] Create `src/app/core/mocks/` with a small in-memory store helper (list, filter, paginate, CRUD). Plus the interceptor and a route registry.
- [x] Add mock datasets (`devices`, `people`, `playlists`, `media`, `misc`, `external` mock files): licenses, screens, hosts, dealers, users, advertisers, playlists, blocks, templates, template-zones, channels, collections, channel-library, media-library, folders, folder-contents, activity logs, dashboard stats, territory, cities, timezones, business categories, drafts, player events, device control, chatbot.
- [x] Type all mocks with the existing `ApiX` and `UIX` interfaces.

### Phase 2: Auth removal

- [x] Rewrite `AuthService` as a mock (fixed user plus roles, `login(role)`, `logout`, same signals).
- [x] Remove `@auth0/auth0-angular` from `app.config.ts`, `main.ts` and `package.json`, then refresh `package-lock.json`.
- [x] Delete `auth.interceptor.ts` and its registration, plus the `callback` view. `auth-loader` is kept: the check-session view still uses it.
- [x] Simplify the `login` view to the mock sign-in. `block` and `check-session` need no change.
- [x] Keep `auth-guard`, `guest-guard` and `role.guard` working against mock state.
- [x] Mock the email-verification and password-reset calls in `AuthService` (zero cooldown).
- [x] Remove the `/auth` routes and update `guest-guard`.

### Phase 3: Service-layer swap (about 43 services)

- [x] Replace the backend behind every `HttpClient` call with the mock interceptor. Service code is unchanged.
- [x] `socket.service` and `player-events-socket.service` need no stub: the mock `/api/config` returns an empty `wsUrl`, so `connect()` returns early and no socket opens.
- [x] Stub `filestack.service` uploads with an in-memory client (`mock-filestack.ts`) that simulates progress and returns an object URL. `channel-library-upload.service` goes through it. The `filestack-js` dependency is removed.
- [x] `serpapi`, `chatbot`, `environment`, timezone, CDN conversion calls and reverse geocoding are answered by the interceptor and a `fetch` shim (`mock-fetch.ts`). The activity-log export returns a placeholder file.
- [x] `provideHttpClient` stays: the mock interceptor is an `HttpClient` interceptor, so services keep working unchanged.

### Phase 4: Backend and infra removal

- [x] Delete `src/server/`, `tsconfig.server.json`, `lambda.mjs`, `proxy.conf.json`, `scripts/build-server.mjs` and `scripts/check-security-headers.mjs`. Drop `proxyConfig` from `angular.json`.
- [x] Update `package.json` scripts: `start` becomes `ng serve`; `start:bff`, `postbuild`, `build:bff`, `serve` and `test:headers` are removed.
- [x] Remove server-only dependencies: express, helmet, cookie-parser, compression, `@vendia/serverless-express`, dotenv, sharp, axios, mkcert, concurrently, `@types/express` and `@types/compression`. `tsconfig.spec.json` now lists the `node` types, which `@types/express` used to bring in.
- [x] Delete `terraform/`, `terraform-preview/`, `apprunner.yaml`, `deploy-bash.sh`, `Dockerfile`, `.dockerignore`, `scripts/deployment/`, `scripts/push-initial-image.sh`, `.forgejo/workflows/` and the GitHub deploy and preview workflows. `forgejo-mirror.yml` and `security-scan.yml` are kept.
- [x] Clean `.env.example` (only `NPM_TOKEN` is left). The Dockerfile is deleted.
- [x] Remove husky: `.husky/`, the `prepare` script, the `husky` dependency, `core.hooksPath`, and the pre-commit gate section of `.claude/CLAUDE.md`. (`commitlint.config.js` is left in place; it only ran from the removed `commit-msg` hook.)

### Phase 5: Tests and docs

- [x] Specs that mock `HttpClient` need no change. The login spec is rewritten, and specs for the mock layer are added.
- [x] Delete specs for removed code (callback view and server utils).
- [x] Rewrite README, update `.claude/CLAUDE.md` sections 1 and 6, and delete the deployment, Terraform, BFF and Auth0 flow docs. `docs/repo_guides.md` and `docs/ARCHITECTURE.md` still describe the old setup and were left alone.

### Phase 6: Verify

- [x] `tsc` (app and spec) and `ng build` pass. Remaining `auth0` mentions are data field names such as `auth0UserId` and a service method name, not runtime Auth0 code. `/api/` and `HttpClient` remain on purpose: they are answered by the mock interceptor.
- [x] Full suite: 102 failed and 2212 passed, against 103 failed on the pre-change commit (same files; one flaky difference in `edit-channel-modal`). No new failures.
- [ ] Run `ng serve` and click through login, dashboard, licenses, hosts, dealers, users, playlists, channels, media library, and the role switcher.
- [ ] Run a Snyk code scan on the new mock and auth code and fix any issues. (Blocked: Snyk needs interactive sign-in, which is not possible in this session.)
- [x] Run Prettier on touched files.

## Risks

- The scope is large: about 43 services and 12k lines of service code. Suggested split into three commits: (1) mock layer and auth, (2) services, (3) infra removal.
- Components that read raw HTTP error shapes or cookies may need small fixes.
- Removing the BFF drops thumbnail generation and cookie sessions. The UI will show static placeholder images instead.
