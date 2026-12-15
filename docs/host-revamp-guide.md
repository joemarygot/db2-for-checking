# NTV Host Installation — Recreation Guide & Progress Tracker

> Purpose: a phase-by-phase blueprint to **recreate this exact application** on **Angular 22**, while improving code quality. Nothing about functionality or validation should be lost. Each phase is self-contained, has its own checklist, and ends with a checkpoint where you decide whether to continue.
>
> How to use: work top to bottom. Mark each task `[x]` as you finish it. When a phase's checklist is fully green, I will ask if you want to continue to the next phase. The **Progress Tracker** below is the single source of truth for "what's done".

---

## 📊 Progress Tracker

| # | Phase | Scope | Status |
|---|-------|-------|--------|
| 0 | Project Setup & Tooling | Workspace, packages, Tailwind, environments, build configs | ⬜ Not started |
| 1 | Domain Models & Constants | Interfaces, types, enums, constants (form fields, steps, validators source) | 🟡 In progress |
| 2 | Services Layer | State, draft autosave, API services, session, release version | 🟡 In progress |
| 3 | Routing, Guards & App Config | Routes, session guard, role resolver, Google Maps loader, app initializers | 🟡 In progress |
| 4 | Layout Shell & Shared Components | Layout, sidebar stepper, toast, lottie, release-version, drafts-modal | ⬜ Not started |
| 5 | Flow Container (Orchestrator) | Step/sub-step navigation, validation gating, overlays, submit modals | 🟡 In progress |
| 6 | Step 1 — Create Host | Search host place, create host place, business hours, licenses | 🟡 In progress |
| 7 | Step 2 — Create Screen | Screen info, choose template, assign playlist, upload content | 🟡 In progress |
| 8 | Step 3 — Set Installation Date | Per-license date scheduling, past-date handling | ⬜ Not started |
| 9 | Step 4 — Review & Submit | Review summary, confirmation checkboxes, submission pipeline | ⬜ Not started |
| 10 | Error Pages, Session Expiry & Final Integration | Forbidden, not-found, beforeunload, end-to-end wiring, build verification | ⬜ Not started |

Status legend: ⬜ Not started · 🟡 In progress · ✅ Done · ⚠️ Blocked

> **Implementation note (2026-06-22):** Rebuild lives **inside the existing `ncompasstv-dashboard` Angular 22 app** (reusing its build/auth/UI infra), not a separate workspace. Wizard at route `hosts/create` → `CreateHostComponent`. Verified: `ng build` clean.
>
> **Done so far (by phase):**
>
> - **Phase 1 — Domain Models & Constants (partial):** Step-1 contracts live in **`@core/services/hosts/create-host/`** — `create-host.interfaces.ts` (`HostDetails`, `BusinessDayHours`, `HourPeriod`, `LicenseEntry`, `HostStepperStep`, `HostStepId`) and `create-host.constants.ts` (`INSTALLATION_STEPS`, `createDefaultBusinessHours`). Feature-only form constants stay under `features/hosts/constants/`: `create-host-options.constant.ts` (license/category/region/timezone lists), `create-host-place.constant.ts` (`STATE_OPTIONS`, `isCanadianState`, US/CA postal patterns). Screen/installation/review models still pending.
> - **Phase 2 — Services Layer (partial):** In **`@core/services/hosts/create-host/`** (mirrors the create-user wizard's `@core/services/users/` layout): `CreateHostStateService` (wizard-scoped signal draft store for `HostDetails`: `patchHostDetails`, uuid license-slot generation, business hours) and `CreateHostStepsService` (signal step-navigation engine: active/visited index, sub-step state, validation trigger, per-step completed/error flags). Both exported from the `@core` barrel; still component-provided so each wizard visit resets. Draft autosave, Form-Drafts API, host/category/timezone APIs, session/release still pending (some covered by existing dashboard services).
> - **Phase 3 — Routing (partial):** `hosts/create` route wired to `CreateHostComponent` behind `authGuard`. Session/identity guard, role resolver, Google Maps loader use the dashboard's own auth and are out of scope here.
> - **Phase 5 — Flow Container / Orchestrator (partial):** `CreateHostComponent` shell — sidebar `ntv-stepper` (status-coloured), prev/next nav, `@switch` over 4 step bodies, click-nav gated to visited steps. **Next-gating wired for Step 1**: `goNext()` advances the search→form sub-step, then blocks while the host form is invalid and triggers `requestValidation()` (via `CreateHostStepsService.validationTick`) to surface errors. Submit/error/past-date/drafts modals, overlays, session effect still pending.
> - **Phase 6 — Step 1 Create Host (partial):** ✅ Manual host form on **Angular 22 stable Signal Forms** — `CreateHostPlaceComponent` (`form()` + `hostFormSchema`, full validation table), `BusinessHoursComponent` (per-day open/24h/periods, close>open + no-overlap), `business-hours.util.ts`. ✅ `SearchHostPlaceComponent` — dealer dropdown, Google Places text search, `<google-map>` (Map/Satellite) + marker, prefill into the draft. ✅ Pantry `ntv-stepper` sub-stepper; step engine owns sub-step state + validation trigger + `currentStepCompleted`; form mirrors validity to the stepper and reveals all errors on a blocked Next (cascading `markAsTouched()`). ✅ Header chrome: "Create a Host" + subtitle, "Saved to draft!" + My Drafts (stub), "Back to Old Host Installation". ⬜ Drafts modal + server autosave (Phase 2/4), bulk-hours/timepicker.
>
> **Signal Forms conventions adopted:** schema-driven validation (`required`/`maxLength`/`pattern`/`validate`); bind controls with `[formField]="form.field"`; read state via `form.field().touched()/.valid()/.errors()`; mirror validity into the stepper with an `effect`. Form binds directly to the draft signal, so edits persist without manual sync (replaces the old reactive-forms `valueChanges`→draft effects seen in `create-user`). Native `<select>` used where category/timezone APIs are stubbed — swap to pantry `Autocomplete` when wired.

---

## 🗺️ Application Overview

**What it is:** A guided, single-page **multi-step wizard** that lets an authorized user (admin / tech / dealer / dealer-admin) install a new "Host" (a physical business location running n-Compass TV signage). The wizard collects host details, configures a screen layout with playlists, schedules installation dates per license, and submits everything in one payload. Work is **auto-saved to a server-side draft** continuously so the user can resume.

**The 4 main steps** (each may have internal sub-steps):

1. **Create a Host** — pick a dealer, then either search an existing business (Google Places) or fill the host form manually (address, geo, category, business hours, number of licenses).
2. **Create Screen** — name/describe the screen + type, choose a layout template, assign a playlist to each template zone (with content upload).
3. **Set Installation Date** — assign a calendar date to each license generated in step 1.
4. **Review Information** — read-only summary + two confirmation checkboxes, then submit.

**Key cross-cutting behaviors to preserve:**
- Signal-based reactive state everywhere (no NgRx).
- Continuous **debounced draft autosave** to a Form Drafts API; drafts can be listed, loaded, deleted.
- Rich **per-step and per-sub-step status indicators** (not-started / in-progress / completed / warning / error) shown in the sidebar stepper, with cascade-warning logic.
- **Session/identity guard**: route `userId` must match a cookie; mismatch → `/forbidden`. Hash-based routing.
- Google Maps (Places + Marker) script injected at startup; Filestack/Transloadit for uploads; Lottie animations; ApexCharts available.

---

## 🧱 Tech Stack & Packages (current vs. Angular 22 target)

### Current (Angular 20, Nx 21.2.2 monorepo)

**Runtime dependencies**
| Package | Version | Used for |
|---|---|---|
| `@angular/*` (common, core, forms, router, compiler, platform-browser) | `~20.0.0` | Framework |
| `@angular/cdk` | `^20.1.2` | Overlays/a11y primitives (via component-pantry) |
| `@angular/google-maps` | `^20.1.3` | Maps + Places integration |
| `@lottiefiles/lottie-player` + `lottie-web` + `ngx-lottie` | `2.x / 5.x / 20.x` | Animations (loading/success) |
| `apexcharts` + `ng-apexcharts` | `5.x / 1.17` | Charts |
| `filestack-js` | `^4.1.4` | File/content uploads |
| `transloadit` | `^3.0.2` | Upload/transcode pipeline |
| `uuid` | `^11.1.0` | Client-side ID generation (licenses, playlists, contents) |
| `rxjs` | `~7.8.0` | HTTP + async |
| `zone.js` | `~0.15.0` | Change detection (see migration note) |

**Internal library:** `@ntv-scaffolding/component-pantry` — a shared UI kit (Button, Modal, Stepper, Autocomplete, FILE_ICONS, StepData, StepperConfig, etc.). This is a workspace library, **not on npm**. For the rebuild you must either (a) port the needed pantry components, or (b) replace them with your own primitives. Track which pantry exports are used per phase.

**Dev tooling:** Nx, Jest + jest-preset-angular, Playwright (e2e), Storybook (pantry), ESLint (angular-eslint), Prettier, Tailwind 3 + PostCSS + autoprefixer.

### Angular 22 target — migration notes
- [ ] **Zoneless**: Angular 22 supports zoneless change detection. Since the app is already fully signal-based, drop `zone.js` and use `provideZonelessChangeDetection()` instead of `provideZoneChangeDetection({ eventCoalescing: true })`. Verify no code relies on `setTimeout` triggering CD (several places use `setTimeout` for sequencing — audit them).
- [ ] Bump all `@angular/*`, `@angular/cdk`, `@angular/google-maps` to v22.
- [ ] `ngx-lottie` v22 (or switch to direct `lottie-web` wrapper component to drop the dependency).
- [ ] Keep standalone components (already the default; never set `standalone: true`).
- [ ] Replace `@HostBinding`/`@HostListener` usages (if any) with the `host` object.
- [ ] Decide monorepo: stay on Nx (bump to Nx that supports ng22) **or** rebuild as a single Angular CLI app. Recommendation: single CLI app unless you need the pantry library workspace — simpler.
- [ ] Tailwind: consider Tailwind 4 (CSS-first config) but Tailwind 3 port is lower-risk; decide in Phase 0.
- [ ] `@types/node` is `^18` — bump to match your Node 22 runtime.

---

## Phase 0 — Project Setup & Tooling

**Goal:** A buildable empty Angular 22 app that mirrors this project's build/serve/environment topology.

**Build/serve topology to reproduce (from `project.json`):**
- Builder: `@angular/build:application`, entry `src/main.ts`, polyfills `zone.js` (remove if going zoneless).
- Global style: single `src/styles.css` (Tailwind entry). Assets served from `public/`.
- **Environments via fileReplacements**: `environment.ts` (default = development) is swapped for `environment.{production|staging|feature}.ts` per configuration. Configurations present: `production` (default), `development`, `staging`, `feature` (+ a `research` env file exists).
- Dev server runs on host `local-host-dev.n-compass.online` port **64661** (custom host needed so the auth cookie domain matches — add to your hosts file / keep this).
- Production budgets: initial warn 2mb / error 4mb; component style warn 60kb / error 80kb.
- Routing uses **hash location** (`withHashLocation()`), so static hosting works without server rewrites.

**Environment shape** (recreate all variants — values below are the development set):
```ts
export const environment = {
  production: false,
  base_uri: 'https://api-development.n-compass.online:8005/api/',
  fastedge: 'https://fastedgeapidev.n-compass.online/nc/googleapi/searchplaces?place=',
  googleBusinessApiKey: '…',
  google_key: '…',            // Google Maps JS key (Places + Marker libs)
  timezone_key: '…',          // timezonedb.com key
  dashboardURL: 'https://dev-dashboard.n-compass.online/',
  form_drafts_api: 'https://dev-api.n-compass.online/api/v2/form-drafts',
  filestack: { apiKey: '…' },
  s3: { region: 'us-east-1', bucketName: 'n-compass-filestack' },
  cookie_name: 'dev_nctvUserId',
  show_version: true,
};
```
> ⚠️ Security: the current repo commits real API keys into env files. For the rebuild, move secrets out of source (build-time injection / runtime config) — at minimum, do not reuse production keys in dev. Flag for Snyk scan after Phase 0.

**Tasks**
- [ ] Create Angular 22 app (CLI or Nx — decide per migration notes).
- [ ] Configure 5 environments (`development`/default, `production`, `staging`, `feature`, `research`) + fileReplacements per build configuration.
- [ ] Add Tailwind (v3 port or v4) + PostCSS + autoprefixer; wire `styles.css`.
- [ ] Set custom dev-server host/port (or document the hosts-file entry).
- [ ] Add production budgets.
- [ ] Configure hash routing placeholder; confirm app boots to a blank shell.
- [ ] ESLint (angular-eslint) + Prettier; port the `best-practices.md` rules.
- [ ] Decide zoneless vs zone; move secrets out of committed source.
- [ ] Run Snyk code scan on the scaffold (per security policy).

**Checkpoint:** App serves a blank page on the correct host/port with all environments switching. → Ask to continue to Phase 1.

---

## Phase 1 — Domain Models & Constants

**Goal:** All TypeScript contracts and static data in place, so later phases compile against real types.

**Interfaces directory (`src/app/interfaces`)** — recreate all:
`api-category`, `api-content`, `api-email-user`, `api-installation-flow`, `api-playlist`, `api-response`, `api-screen-type`, `api-template`, `business-hours`, `category`, `city-state`, `dealer`, `file-upload`, `final-draft`, `form-field`, `google-business-profile`, `google-business`, `installation-flow`, `installation-step`, `license`, `location-search`, `release-version`, `store-hours`, `timezone` (+ barrel `index.ts`).

**Core draft model (`installation-flow.interface.ts`)** — the heart of state. `InstallationFlowDraft` aggregates the four steps:
- `createHost: CreateHostState` — `searchHostPlace`, `hostDetails` (dealerId, businessName, lat/long, address, city, state, postalCode, region, **storeHours: StoreHour[]**, category, generalCategory, timezone, logo, contactPerson, contactNumber, **numberOfLicense: {name, licenseId}[]**, string-indexable), `licensesToGenerate[]`, `generatedLicenses[]`.
- `createScreen: CreateScreenState` — screenName, description, screenType(+Id), templateId, **totalZones**, **screenZonePlaylists: TemplateZone[]**, `playlistsToCreate[]` (with content snapshots), `contentsToCreate[]`, string-indexable. Plus `CreatePlaylist` / `AddPlaylistContents` / `Content` payload shapes.
- `setInstallationDate: SetInstallationState` — array of `{ licenseId, licenseName, installDate, bgColor? }`. Plus `LicenseColorMapping`.
- `reviewInformation` — `{ isConfirmationChecked?, isTerritoryConfirmationChecked: { isChecked, confirmationDate } }`.
- Draft meta: `id`, `createdAt`, `dateUpdated`, `metadata.{title,description}`, `name`, `content`.

**Store hours model** (`StoreHour`): `{ id, label, day, periods: Period[], status }`; `Period` has `open`/`close` display strings + `openingHourData`/`closingHourData` `{hour,minute,second}` + optional `is24Hours`. (Business-hours UI uses a richer `DayOfWeek`/`HourRange` shape — see `business-hours.interface.ts`.)

**Types (`src/app/types`)**: `installation-step.types` (`InstallationStepId`, `StepStatus` enum, `StepStatusInfo`, `StepStatusMap`), `url-filters.type`, `user-role.enum` (+ barrel).

**Constants (`src/app/constants`)** — recreate exactly:
- `installation-flow.constants.ts` — `INSTALLATION_STEPS` (4 steps: ids `step1..step4`, labels "Create a Host / Create Screen / Set Installation Date / Review Information", subtitles, descriptions), `DEFAULT_STEPPER_CONFIG` (vertical-reverse, accent, clickable, allowSkipping), `SUB_STEPPER_CONFIG`, `STEPPER_CONFIGS`.
- `sub-steps.constants.ts` — `CREATE_HOST_SUB_STEPS` (`search-host`, `create-host`).
- `form-field.constant.ts` — `LIMITED_LENGTH_FIELDS` (businessName/contactPerson/address/screenName/description = 100), **`HOST_FORM_FIELDS`** and **`CREATE_SCREEN_FORM`** (full validator definitions — see Phase 6/7 validation tables).
- `license.constant.ts` — `LICENSE_OPTIONS` (sample 1–6).
- `role-definition.constant.ts` — `Role_Definition` enum (admin/tech/dealer/host/advertiser/sub-dealer/dealeradmin/guest GUIDs).
- `days-of-week.constant.ts` — `DAYS_OF_WEEK` (Sun–Sat with abbr SN/M/T/W/TH/F/ST).
- `svg.constants.ts` — inline SVG/icon factories (e.g. `savingFileIcon(sanitizer)`).

**Tasks**
- [ ] Port all interfaces (+ barrel).
- [ ] Port all types + enums (+ barrel).
- [ ] Port all constants (+ barrel), preserving exact field labels (asterisks matter — they drive "required" UI) and validator arrays.
- [ ] Confirm `tsconfig` strict mode; no `any` in new code (existing code uses `any` heavily — improve where safe).

**Checkpoint:** Everything type-checks in isolation. → Ask to continue to Phase 2.

---

## Phase 2 — Services Layer

**Goal:** Reactive state + persistence + API access, independent of UI.

**Services (`src/app/services`, all `providedIn: 'root'`):**

1. **`InstallationFlowStateService`** — owns the `InstallationFlowDraft` signal. API: `getDraftState()` (computed), `updateStepState(key, partial)` (shallow-merges per step), `getStepState(key)`, `resetDraftState()`, `setDraftState(state)`. This is the in-memory draft.
2. **`InstallationFlowService`** (aka `InstallationStepService`) — step navigation + status engine. Holds `_steps`, `_currentStepIndex`, `_visitedSteps`, `_stepVisitCounts`, sub-step trackers, `_flaggedErrorFields`, `_stepStatuses`, overlay-request flags, navigation lock. Exposes computed `steps/currentStep/currentStepIndex/isFirstStep/isLastStep/canProceed/stepStatuses/currentStepStatus/hasAnyErrors` and **sub-step error/warning computeds** (`step1SubStepErrors/Warnings`, `step2SubStepErrors/Warnings`). Owns **all step validation** (`validateStepRequiredFields`, `validateCreateHost/Screen/InstallationDate…`, `hasStoreHoursValidationErrors`, `isDateInPast`) and **stepper color logic** (`updateStepStates` with completed/warning/error + cascade warnings). This is the most logic-dense service — port it carefully (see Phase 5/6 for the rules it encodes).
3. **`InstallationDraftApiService`** — bridges state ↔ Form Drafts API with **debounced autosave**. Exposes `isSaving`, `isPendingSave`, `isLoadingDraft` signals consumed by the UI to gate navigation.
4. **`FormDraftsApiService`** — generic drafts CRUD/list/pagination against `form_drafts_api`.
5. **`InstallationApiService`** — installation submit + lookups.
6. **`HostService`** — host-related API (dealers, categories, cities/state, google store hours, etc.).
7. **`ContentsService`** — content list/dedupe/remove.
8. **`FilestackService`** — uploads (filestack-js / transloadit / S3 webhook `processhandler`).
9. **`ReleaseVersionService`** — fetches `releaseversion/version`.
10. **`SessionExpirationService`** — `isExpired` signal, `notifyExpired()`, `reset()`.
11. **`BaseService`** — shared HTTP base (base_uri, headers, error mapping).

**API endpoint catalog (`environments/api-endpoints.ts`)** — recreate `API_ENDPOINTS` map (categories, cities/state, contents incl. dealer-admin variants, templates, dealers minified, google store hours, licenses by dealer, playlists, screen types, timezone, user role, release version, filestack `processhandler`, etc.).

**Tasks**
- [ ] Port `InstallationFlowStateService` (draft signal store).
- [ ] Port `InstallationFlowService` (navigation + validation + status engine) — keep method names; improve typing.
- [ ] Port `InstallationDraftApiService` (debounced autosave + saving/pending/loading signals).
- [ ] Port `FormDraftsApiService`, `InstallationApiService`, `HostService`, `ContentsService`, `FilestackService`, `ReleaseVersionService`, `SessionExpirationService`, `BaseService`.
- [ ] Port `API_ENDPOINTS`.
- [ ] Unit-test validation methods (pure, high value).

**Checkpoint:** Services compile; validation unit tests pass. → Ask to continue to Phase 3.

---

## Phase 3 — Routing, Guards & App Config

**Goal:** Boot sequence, identity gating, and external script loading.

**Routes (`app.routes.ts`)**
- `user/:userId` → `FlowContainer` (guard `sessionGuard`, resolve `UserRoleResolver`).
- `user/:userId/dealer/:dId` → `FlowContainer` (same guard + resolver).
- `forbidden` → `ForbiddenPage`. `**` → `NotFoundPage`.

**`sessionGuard` (CanActivateFn):** parse `document.cookie`, read `environment.cookie_name`; fall back to a hardcoded `FALLBACK_USER_ID` if cookie missing; normalize (trim + strip quotes); if route `userId` is present and ≠ cookie userId → redirect to `/forbidden`. Otherwise allow.

**`UserRoleResolver`:** fetches the user's role (`get_user_role_by_id`) and maps to `Role_Definition`; drives dealer-vs-admin routing/behavior differences in the flow.

**`app.config.ts` providers (recreate the boot order):**
- `provideBrowserGlobalErrorListeners()`.
- Change detection: `provideZoneChangeDetection({ eventCoalescing: true })` → **swap to `provideZonelessChangeDetection()` for ng22**.
- `provideRouter(appRoutes, withHashLocation())`.
- `provideHttpClient()`.
- **App initializer #1 — session/identity check**: parse cookies + extract `userId` from the hash/path/query; on localhost use the route userId as the "cookie" id; if route id present and mismatched/missing → `sessionExpirationService.notifyExpired()`. (Remove the committed `console.log`s in the rebuild.)
- **App initializer #2 — Google Maps loader**: inject `<script>` for `maps.googleapis.com/maps/api/js?key=${google_key}&libraries=places,marker&v=weekly&loading=async`; resolve on load; never block bootstrap on failure; dedupe if a script tag already exists.

**Tasks**
- [ ] Port routes + `sessionGuard` (keep normalization + fallback semantics; consider externalizing the fallback id).
- [ ] Port `UserRoleResolver` (+ barrel in `resolvers/`).
- [ ] Port `app.config.ts` boot order; convert to zoneless; strip console logs.
- [ ] Port `main.ts`, `index.html`, `app.ts/html/css`.
- [ ] Verify guard redirects and Maps script injection.

**Checkpoint:** Navigating to `/user/:id` loads the (empty) container; wrong id → `/forbidden`; Maps script present. → Ask to continue to Phase 4.

---

## Phase 4 — Layout Shell & Shared Components

**Goal:** The visual frame + reusable pieces the flow depends on.

**Components (`src/app/components`):**
- **`Layout`** — page chrome (header with title/subtitle, content slot, sidebar slot, footer nav).
- **`Sidebar`** — the **main vertical stepper** (uses pantry `Stepper` + `DEFAULT_STEPPER_CONFIG`); renders the 4 steps with status colors (completed/warning/error/active) sourced from `InstallationFlowService.stepStatuses`/`steps`; clickable navigation with disable logic (`isStepDisabled`).
- **`ToastMessage`** — transient notifications (validation toasts, save toasts).
- **`LottieAnimation`** — wraps ngx-lottie for loading/success animations.
- **`ReleaseVersion`** — shows app version when `environment.show_version` (from `ReleaseVersionService`).
- **`DraftsModal`** — lists saved drafts (paginated) and lets the user load/delete/start-new; integrates with `FormDraftsApiService`.

**Pages (`src/app/pages`):** `ForbiddenPage`, `NotFoundPage` (build here; wired in Phase 3 routes).

**Pantry exports used here:** `Button`, `Modal`, `Stepper`, `StepData`, `StepperConfig`, `FILE_ICONS`. Decide: port or replace.

**Tasks**
- [ ] Build `Layout`, `Sidebar` (status-driven stepper), `ToastMessage`, `LottieAnimation`, `ReleaseVersion`, `DraftsModal`.
- [ ] Build `ForbiddenPage`, `NotFoundPage`.
- [ ] Resolve pantry dependency (port vs replace) for the exports above.
- [ ] Verify stepper reflects status signals and click-navigation respects disable rules.

**Checkpoint:** Shell renders with a working (empty-content) stepper and drafts modal. → Ask to continue to Phase 5.

---

## Phase 5 — Flow Container (Orchestrator)

**Goal:** The brain that renders the active step, coordinates sub-steps, gates navigation by validation, and runs the submit/draft modals. (Source: `flow-container.ts` — ~3,400 lines; deep-study this file when we reach this phase.)

**Responsibilities to reproduce:**
- Render the active step component (`CreateHost`/`CreateScreen`/`SetInstallation`/`ReviewInformation`) via `currentStep`.
- Optional `viewChild` queries for each step + sub-step child component (used to trigger their validation).
- **Next-button logic** (`isNextDisabled`/`isNextButtonDisabled`/`isNextButtonLoading`): gates per step & sub-step using draft state; blocks while autosave is saving/pending (except step3); special-cases assign-playlist loading.
- **Submit-button logic** (`isSubmitDisabled`): on step4, disabled unless **both** confirmation checkboxes are checked and submit modal not open; other steps gated by `hasAnyErrors`.
- **Navigation** (`nextStep`): advance sub-steps before main steps; per-step validation with toast triggers (step3 installation-date validation, assign-playlist "next click" toast); persist step3 completion/error; call `validateCurrentStep`/`validateCurrentSubStep` before advancing.
- **Draft loading on init** (`loadCurrentDraftIfExists`) + **auto-redirect to first incomplete sub-step** (`getFirstIncompleteSubStepForStep1/2`) and **field-flagging from draft** (`flagMissingFieldsInCreateHost`, `handleSubStep1Validation`, `handleZipCodeValidationFromDraft`, `handleDealerValidationStep`).
- **Past-date cleanup** when entering step3 (`checkAndCleanPastDates`, `isDateInPast`) + a **past-dates modal** (`pastDatesCount`, `pastDatesDetails`).
- **Validation-errors modal** + **submit-error modal** + **reassignment/dealer-deleted error detection** (`hasReassignmentError`, `isDealerDeletedError`).
- **Step-overlay** brief loaders on entering step1/step3 (consume one-time request flags).
- **Session-expiry effect** → navigate `/forbidden` with a countdown; **beforeunload** guard during submission.
- **Effects** that revalidate step completion when draft state changes (debounced via `setTimeout` — re-audit for zoneless).
- Submit confirmation modal + email-notify config (`email.constants.ts`, `getEmailNotifyConfig`).

**Tasks**
- [ ] Recreate `FlowContainer` (template + class), wiring all step components.
- [ ] Reproduce next/submit gating computeds exactly.
- [ ] Reproduce `nextStep` sub-step→step progression + per-step validation/toasts.
- [ ] Reproduce draft load + first-incomplete redirect + field flagging.
- [ ] Reproduce all modals (submit, submit-error, validation-errors, drafts, past-dates, session-expired).
- [ ] Reproduce overlays, session effect, beforeunload.
- [ ] Audit every `setTimeout` for zoneless correctness.

**Checkpoint:** Can navigate all four steps (with empty step bodies) and modals behave. → Ask to continue to Phase 6.

---

## Phase 6 — Step 1: Create Host

**Goal:** Dealer selection + business search + manual host form + business hours + license count. Two sub-steps: **Search Host Place** (0) and **Create Host Place** (1).

**Sub-components (`installation-flow/steps/create-host`):** `create-host` (sub-stepper host), `search-host-place`, `create-host-place` (+ `create-host-place.constants.ts` incl. `isCanadianState`), `components/bulk-hours`, `components/host-timepicker`.

**Functionality:**
- **Search Host Place:** dealer autocomplete (required), business search via Google Places / `fastedge` proxy; selecting a business prefills the host form (address, lat/long, city/state, store hours from `get_google_store_hours`). City validated against API (`get_all_cities_state`); failure triggers `triggerCityValidationFailed`.
- **Create Host Place:** the `HOST_FORM_FIELDS` reactive form; number-of-licenses autocomplete that generates license entries (`numberOfLicense: {name, licenseId}[]`, uuid-based) → these flow to step3; business-hours editor (`DAYS_OF_WEEK`, per-day `HourRange[]`, 24-hour toggle, bulk-hours apply-to-multiple-days, timepicker); country-aware postal-code validation (US vs Canada via `isCanadianState`).

**Validation rules (must preserve exactly):**

| Field | Rule |
|---|---|
| `businessName` | required, max 100 |
| `numberOfLicense` | required, must be non-empty array |
| `generalCategory` | required |
| `category` | required (autocomplete) |
| `contactPerson` | optional, max 100 |
| `contactNumber` | optional; **if present must match `^[0-9]{10}$`** (min/max length 10) |
| `latitude` / `longitude` | required |
| `address` | required, max 100 |
| `city` | required (autocomplete; validated against API) |
| `state` | required |
| `region` | required |
| `postalCode` | required; **US** `^[0-9]{5}$`; **Canada** `^[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9]$`; country chosen by `isCanadianState(state)` |
| `timezone` | required (autocomplete) |
| **Business hours** | per day with `status=true`: each period `close > open`; **no overlapping** periods (sorted-interval check); `is24Hours` ⇒ 00:00→23:59. Any violation blocks Next. |

- Sub-step 0 Next gate: `dealerId` non-empty. Sub-step 1 Next gate: all required fields valid **and** business hours valid (`validateStepRequiredFields(0)`).
- Draft-driven redirect: `getFirstIncompleteSubStepForStep1` → 0 if dealer missing, 1 if required host fields/contact/postal/hours invalid.

**Tasks**
- [x] Build `create-host` sub-stepper (pantry `ntv-stepper`) + `search-host-place` — dealer dropdown (`DealerService.getDealers`), Google Places text search, `<google-map>` (Map/Satellite), prefill name/address/geo/city/state/postal into the draft. *(My Drafts + "Saved to draft!" header chrome shown; drafts modal pending Phase 4)*
- [x] Build `create-host-place` form (all fields, license generation) — **Signal Forms** (`CreateHostPlaceComponent` + `hostFormSchema`). *Selects use native `<select>` until category/timezone APIs land; swap to pantry `Autocomplete` then.*
- [x] Build business-hours editor + 24h toggle (`BusinessHoursComponent`, close>open + no-overlap rules). *`bulk-hours` apply-to-many + dedicated timepicker still pending.*
- [x] Implement country-aware postal validation (US/CA via `isCanadianState`) + contact-number 10-digit pattern. *City API validation pending (needs endpoint).*
- [x] Wire field-flagging from the container — `goNext()` gates Step 1 on form validity and triggers `requestValidation()` → form `markAsTouched()` reveals errors; stepper status mirrored via `effect`. *(dealer-specific flagging pending the search sub-step)*
- [x] Verify validation rows above compile & gate the stepper. *(server autosave pending — Phase 2 draft API)*

**Checkpoint:** Step 1 manual form functional & validated (Signal Forms). Remaining: search sub-step + container gating + autosave. → Continue to Phase 7 or finish Step 1 integrations.

---

## Phase 7 — Step 2: Create Screen

**Goal:** Screen metadata + template choice + per-zone playlist assignment + content upload. Three sub-steps: **Create Screen Info** (0), **Choose Template** (1), **Assign Playlist** (2).

**Sub-components (`installation-flow/steps/create-screen`):** `create-screen` (sub-stepper), `create-screen-info`, `choose-template` (+ `services/choose-template.service.ts`), `assign-playlist` (+ `assign-playlist.util.ts`, `components/assign-playlist-thumbnail`, `upload-content-modal`, plus `types/*` and `constants/*` and `utils/s3-url.util.ts`).

**Functionality:**
- **Info:** `CREATE_SCREEN_FORM` reactive form (screenName, description, screenType autocomplete from `get_screens_type`).
- **Choose Template:** load templates (`get_all_template`), pick one → set `templateId` + `totalZones`; template defines the zone layout.
- **Assign Playlist:** for each template zone assign a playlist (existing via `get_playlist_by_dealer_id` / create new); upload content (Filestack/Transloadit → S3 webhook `processhandler`; dedupe via `content/getallduplicates`); thumbnails; build `screenZonePlaylists[]`, `playlistsToCreate[]`, `contentsToCreate[]`. Has its own loading state (`isStillLoading`) that gates the container's Next button + a "next click" toast.

**Validation rules (preserve):**

| Sub-step | Rule |
|---|---|
| 0 Info | `screenName`, `description`, `screenType` all required & non-empty (`description`/`screenName` max 100) |
| 1 Template | `templateId` required/non-empty |
| 2 Assign Playlist | every assignment has non-empty `playlistId`; `screenZonePlaylists.length ≥ totalZones` (fallback expected zone count = 2) |

- Step-2 sub-step **error vs warning** logic (`step2SubStepErrors`/`step2SubStepWarnings`): a later sub-step with data while basic info missing shows **orange warning**; a visited/worked-on incomplete sub-step (not current) shows **red error**.
- Draft redirect: `getFirstIncompleteSubStepForStep2` → 0/1/2.

> **Restructure (2026-07-10):** Step 2 rebuilt with **two** sub-steps instead of three — sub-step 0 **Create Screen** combines the screen-details form *and* the template grid on one page (`screen-details/`), sub-step 1 is **Assign Playlist** (`assign-playlist/`). Contracts: `ScreenDetails`/`ScreenZoneAssignment` in `@core` create-host interfaces; draft in `CreateHostStateService` (`screenDetails` signal, `selectTemplate` seeds one blank zone assignment per template zone, `assignZonePlaylist`); sub-step engine in `CreateHostStepsService` (`CreateScreenSubStep`). Templates now load from `TemplatesService.getAll()` (`/api/templates`) and render as `ntv-template` zone previews (2026-07-13); screen types remain static constants (`create-screen.constant.ts`) until `get_screens_type` lands.

**Tasks**
- [x] Build `create-screen` sub-stepper + screen-details form — **Signal Forms** (`screenFormSchema`: name/description required max 100, screenType required, templateId required); validity mirrored to the sidebar stepper; blocked Next reveals errors + toast.
- [x] Build template picker (merged into sub-step 0) with zone-count capture — static `SCREEN_TEMPLATES`, card grid with selected ring; picking seeds `zonePlaylists`.
- [x] Build `assign-playlist` (legacy-parity layout, 2026-07-13): left panel renders the chosen template as a live `ntv-template` preview — click a zone to select it, playlist picker below assigns to the selected zone ("Assign Playlist to: {zone}"); right panel lists the assigned playlist's contents (thumbnail grid + type badge + count) with stubbed "+ Add Content"/"Upload Content"/"Create New Playlist" buttons. Assignments still write to the draft (`assignZonePlaylist`); per-zone required errors + toast on blocked Next preserved. *(Zone geometry and playlists-with-contents are **hardcoded mocks** in `features/hosts/constants/assign-playlist.constant.ts` (`ZONE_LAYOUT_PRESETS`, `MOCK_PLAYLISTS`) until the template-zone + playlist-contents APIs land; create-new-playlist, content upload modal, dedupe, S3 url util still pending)*
- [ ] Reproduce `isStillLoading` gating + upload pipeline (Filestack/Transloadit) once content upload lands.
- [x] Orchestrator gating: Next advances details → assign-playlist → Step 3, blocking on each sub-step's completeness; Prev walks back through the sub-steps.

**Checkpoint:** Step 2 fully functional & validated. → Ask to continue to Phase 8.

---

## Phase 8 — Step 3: Set Installation Date

**Goal:** Assign an install date to every license generated in Step 1.

**Component:** `installation-flow/steps/set-installation`.

**Functionality:**
- Render one row per license from `createHost.hostDetails.numberOfLicense`; each gets a date picker → builds `setInstallationDate: {licenseId, licenseName, installDate, bgColor?}[]`.
- Per-license color mapping (`LicenseColorMapping`, `bgColor`) for visual association (and ApexCharts/calendar styling if used).
- **Past-date handling:** `isDateInPast` compares `YYYY-MM-DD` strings against local today (timezone-safe — do **not** parse as UTC midnight). On entering step3 the container strips past dates; a past-dates modal can surface removed entries.
- `triggerValidationToast()` shows a toast and returns validity on Next.

**Validation rules (preserve):**
- `setInstallationDate` must be a non-empty array; **every** entry needs `licenseId` + `installDate`, and **no date in the past**.
- If `numberOfLicense` count = N (>0), require **≥ N valid dated entries**. Otherwise require ≥ 1.
- Step is enabled to navigate freely (Next never hard-disabled on step3), but completion/error status reflects the rule above; cascade-warning if step1/step2 incomplete.

**Tasks**
- [x] Build per-license date assignment UI + color mapping (2026-07-13) — `SetInstallationComponent`: one row per Step-1 license (colour dot from `LICENSE_COLOR_PALETTE`, pantry `ntv-date-picker` with past dates disabled, clear button) + an `ntv-calendar-base` month view showing scheduled installs as colour-coded chips with license legends. *(Calendar renders `event`-typed data because the pantry month view has no `host-installation` cell renderer yet.)* Draft contract: `InstallationDateEntry` in `@core` + `installationDates` signal on `CreateHostStateService` (`assignInstallationDate`/`removeInstallationDate`/`setInstallationDates`).
- [x] Implement timezone-safe past-date check + entry cleanup — dates stored as local `YYYY-MM-DD` strings compared lexicographically; past entries stripped in `ngOnInit` and surfaced via a warning toast (modal deferred).
- [x] Implement validation toast + completion/error status updates — completeness (every license has a non-past date) mirrored to the sidebar stepper; blocked-Next `validationTick` reveals per-row errors + error toast, matching the other steps.
- [ ] Verify count-vs-licenses rule + autosave. *(Autosave pending the Phase 2 draft API; count rule holds since a row exists per license.)*

**Checkpoint:** Step 3 fully functional & validated. → Ask to continue to Phase 9.

---

## Phase 9 — Step 4: Review & Submit

**Goal:** Read-only review + dual confirmation + final submission.

**Component:** `installation-flow/steps/review-information` (queried by container via `reviewInformationComponent`).

**Functionality:**
- Render a complete summary of host, screen/zones/playlists, and installation dates from the draft.
- **Two checkboxes** persisted into `reviewInformation`: `isConfirmationChecked` (general) and `isTerritoryConfirmationChecked {isChecked, confirmationDate}` (territory). Both required to enable Submit (`isSubmitDisabled`).
- **Submit pipeline:** lock navigation; create host → generate licenses → create screen/playlists/contents → schedule installation dates → finalize (via `InstallationApiService`/`HostService`/`ContentsService`/`FilestackService`). Show submitting overlay (Lottie), success modal, and on failure the **validation-errors / submit-error** modals incl. **reassignment** ("already assigned to another host and cannot be reassigned") and **dealer-deleted** detection.
- Email notification config (`email.constants.ts` / `getEmailNotifyConfig`).
- `beforeunload` warns while submitting.

**Validation rules (preserve):**
- `validateStepRequiredFields('step4')` = installation-date rule passes **and** `isConfirmationChecked === true`.
- Submit gated by **both** checkboxes; territory-checked also clears step4 warning/error in stepper.

**Tasks**
- [x] Build review summary (host/screen/dates) from draft (2026-07-13) — `ReviewInformationComponent`: Host Details grid (12 fields, `'—'` fallbacks), Screen Details grid + zone→playlist table, Installation Details table (colour dot + `mediumDate`), each card with an Edit shortcut back to its step (`goToStepIdx`).
- [x] Build both confirmation checkboxes with persistence + dates — pantry `ntv-checkbox` pair in the amber "Ready to Submit?" card; `ReviewConfirmation` contract in `@core` + `reviewConfirmation` signal on `CreateHostStateService` (`setConfirmationChecked`, `setTerritoryConfirmationChecked` stamps `confirmationDate`). Step completes only when both are ticked; blocked-Next `validationTick` reveals per-checkbox errors + toast.
- [ ] Implement submit pipeline + ordering + navigation lock + overlays. *(Pending the installation APIs.)*
- [ ] Implement success + error/validation/reassignment/dealer-deleted modals + email config.
- [ ] Verify dual-checkbox gating + end-to-end submit. *(Checkbox gating mirrors to the stepper now; Submit wiring pending the pipeline.)*

**Checkpoint:** Full happy-path submission works against the API. → Ask to continue to Phase 10.

---

## Phase 10 — Error Pages, Session Expiry & Final Integration

**Goal:** Harden edges and verify the whole flow.

**Tasks**
- [ ] Finalize `ForbiddenPage` / `NotFoundPage` content/styling.
- [ ] `SessionExpirationService` end-to-end: app-initializer detection + container effect → `/forbidden` (+ countdown), `reset()` path.
- [ ] `beforeunload` guard correctness during submit.
- [ ] Release-version banner (`show_version`).
- [ ] Draft lifecycle end-to-end: autosave debounce, list/load/delete, resume to first incomplete sub-step, field-flagging from draft.
- [ ] Cross-step status engine: completed/warning/error + cascade warnings match the original in every scenario.
- [ ] Zoneless audit complete (all `setTimeout`-driven sequencing verified).
- [ ] Tests: port/author Jest unit tests (validation-heavy) + Playwright e2e for the 4-step happy path + guard redirect.
- [ ] Production build within budgets; Snyk scan clean; secrets externalized.

**Checkpoint:** App reaches parity with the original. 🎉

---

## 📎 Appendix A — Pantry (`@ntv-scaffolding/component-pantry`) exports seen so far
`Button`, `Modal`, `Stepper`, `StepData`, `StepperConfig`, `AutocompleteOption`, `FILE_ICONS`. (Extend this list as each phase reveals more; decide port-vs-replace once, in Phase 4.)

## 📎 Appendix B — External integrations checklist
- Google Maps JS (Places + Marker) — startup script injection, `google_key`.
- Google Business / `fastedge` search proxy — `fastedge`, `googleBusinessApiKey`.
- timezonedb.com — `timezone_key`, `get_timezone_by_coordinate`.
- Filestack + Transloadit + S3 (`processhandler` webhook) — uploads.
- Form Drafts API — `form_drafts_api`.
- Core API — `base_uri` + `API_ENDPOINTS`.

## 📎 Appendix C — Known cleanups to make during the rebuild (improvements)
- Remove committed `console.log`s (app.config, services).
- Externalize API keys/secrets out of source.
- Reduce `any` usage; tighten draft typing (esp. `hostDetails` string-indexing, `createScreen` indexer).
- Re-evaluate `setTimeout`-based sequencing under zoneless; prefer effects/`afterNextRender`.
- Externalize the hardcoded `FALLBACK_USER_ID` in `sessionGuard`.
