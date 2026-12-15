# Frontend Coding Standards

These are the coding standards for NCompass TV frontends. They are written from what the `ncompasstv-dashboard` codebase actually does. The figures were measured on 2026-10-07 at commit `db355ffd` on `development`. Where the code was split between two styles, this document picks one; Appendix B explains each of those choices. Where this document conflicts with older guides (`docs/CODING_STANDARDS.md`, `docs/angular-guidelines.md`, `docs/repo_guides.md`, `WARP.md`), this one takes precedence.

**How to read this document**

- **Must**: a review blocker.
- **Should**: the default. Deviate only for a reason you can explain in the PR.
- **Legacy**: a pattern you will see in existing code. Do not copy it into new code. Bring it up to standard when you are already editing that code, and leave untouched code alone.
- Code examples are illustrative. Class and method names in examples are not guaranteed to exist.
- **Scope:** most of §3 (naming), §4 (TypeScript), §6 (JSDoc and comments) and §18 (git) applies to any TypeScript frontend. §5 also applies, except its Angular-specific import headers and path aliases. The remaining sections cover Angular-specific parts: components, templates, Angular services and SSR.

---

## Contents

1. [Stack and tooling](#1-stack-and-tooling)
2. [Project structure](#2-project-structure)
3. [Naming conventions](#3-naming-conventions)
4. [TypeScript](#4-typescript)
5. [Imports and exports](#5-imports-and-exports)
6. [JSDoc and comments](#6-jsdoc-and-comments)
7. [Components](#7-components)
8. [Templates (HTML)](#8-templates-html)
9. [Styling (SCSS, Tailwind, BEM)](#9-styling-scss-tailwind-bem)
10. [Services and HTTP](#10-services-and-http)
11. [State, signals and RxJS](#11-state-signals-and-rxjs)
12. [Error handling and logging](#12-error-handling-and-logging)
13. [Routing, guards and interceptors](#13-routing-guards-and-interceptors)
14. [SSR and browser APIs](#14-ssr-and-browser-apis)
15. [Forms](#15-forms)
16. [BFF server (`src/server`)](#16-bff-server-srcserver)
17. [Testing](#17-testing)
18. [Git workflow](#18-git-workflow)
19. [Reuse before you add](#19-reuse-before-you-add)
20. [PR checklist](#20-pr-checklist)
- [Appendix A: Where ncompasstv-dashboard deviates today](#appendix-a-where-ncompasstv-dashboard-deviates-today)
- [Appendix B: Decisions and rationale](#appendix-b-decisions-and-rationale)

---

## 1. Stack and tooling

| Area              | Choice                                                                       |
| ----------------- | ---------------------------------------------------------------------------- |
| Framework         | Angular 22: standalone components, zoneless, signals, built-in control flow  |
| Language          | TypeScript ~6.0 in strict mode                                               |
| Rendering         | SSR through `@angular/ssr` and an Express 5 BFF                              |
| UI kit            | `@ntv360/component-pantry` (`ntv-*` elements), wrapped by `app-*` components |
| Styling           | SCSS with Tailwind 3.4 through `@apply`, BEM class names                     |
| Async             | RxJS 7.8 for HTTP and time-based streams, signals for state                  |
| Auth              | Auth0 (`@auth0/auth0-angular`), browser only; session cookie through the BFF |
| Charts / maps     | ApexCharts (`ng-apexcharts`), Leaflet, `@angular/google-maps`                |
| Tests             | Jasmine and Karma (`@angular/build:karma`)                                   |
| Formatting        | Prettier 3 with `prettier-plugin-organize-imports`                           |
| Git hooks         | Husky: `pre-commit` runs `pretty:staged`, `commit-msg` runs commitlint       |
| Runtime           | Node 22 (`node:22-alpine` in the Dockerfile)                                 |

There is **no ESLint**. Prettier and commitlint are the only automated checks. Code review enforces everything else in this document.

### 1.1 Formatting (automated; must not be overridden)

```json
{
    "tabWidth": 4,
    "useTabs": false,
    "bracketSameLine": true,
    "trailingComma": "all",
    "singleQuote": true,
    "printWidth": 100,
    "plugins": ["prettier-plugin-organize-imports"]
}
```

- Use 4 spaces, single quotes, trailing commas everywhere, and a print width of 100.
- `bracketSameLine: true` keeps the closing `>` of a multi-line HTML tag on the last attribute line.
- `.editorconfig` sets `max_line_length = 120`. Prettier's 100 wins.
- Do not use `// prettier-ignore`. It appears nowhere in this codebase, so keep it that way.

### 1.2 npm scripts

| Script                                         | When to run                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm start`                                    | Local dev server (`ng serve`).                                                                           |
| `npm run build`                                | **Before every PR.** Builds the production bundle and SSR server, including strict template type-checking. |
| `npm test`                                     | Karma and Jasmine unit tests.                                                                            |
| `npm run pretty` / `pretty:check`              | Format all files, or check formatting. The pre-commit hook already formats staged files.                 |
| `npm run inject:testid:dry`, then `inject:testid` | Add `data-testid` to new templates (see §8.6).                                                        |
| `npm run css:bem`                              | Convert a template's utility classes into BEM classes and SCSS.                                          |
| `npm run test:headers`                         | With `BASE_URL` pointing at a running SSR server, verify the security headers.                           |
| `npm run audit:ci`                             | `npm audit --audit-level=high`. CI runs this on every PR.                                                |

### 1.3 Generating code

`angular.json` sets the selector prefix to `app` and configures schematics so the CLI keeps type suffixes (`.component.ts`, `.service.ts`, `.directive.ts`, `.pipe.ts`, `.interceptor.ts`) and uses SCSS for styles.

```bash
ng g c features/hosts/components/edit-host-modal   # → edit-host-modal.component.{ts,html,scss,spec.ts}
ng g s core/services/hosts/hosts                    # → hosts.service.ts
```

The guard schematic has no `type` set, so the CLI generates `auth-guard.ts`. The standard is `auth.guard.ts` (see §3.2), so add `"type": "guard"` to `@schematics/angular:guard` in `angular.json`.

---

## 2. Project structure

```
src/
├── app/
│   ├── core/                 app-wide singletons, no UI
│   │   ├── services/<entity>/   <entity>.service.ts + <entity>.interface.ts (+ spec)
│   │   ├── services/interfaces/ API envelopes (ApiGetAllResponse, ApiSingleResponse, cache unions)
│   │   ├── dto/                 request DTOs shared across features
│   │   ├── guards/<name>/       functional guards
│   │   └── interceptors/        functional interceptors
│   ├── shared/               reusable across 2+ features
│   │   ├── components/ directives/ pipes/ validators/
│   │   ├── utils/               pure helpers (*.util.ts)
│   │   ├── constants/           global constants (SVG_ICONS, colors, upload config)
│   │   └── interfaces/          cross-feature types (TableColumn, BaseQueryParams, QueryFilter)
│   ├── features/             one folder per route domain
│   ├── layout/               app shells: main-layout (navbar, sub-navbar, MainLayoutStore), authenticated/, public/
│   ├── app.config.ts  app.routes.ts  app.routes.server.ts
├── server/                   BFF: config/ middleware/ services/ types/ utils/
├── server.ts                 Express app: security headers, /api proxy, SSR handler
public/assets/icons/icons-sprite.svg
```

### 2.1 Feature folder layout

```
features/<feature>/
├── <feature>.component.{ts,html,scss,spec.ts}    list / landing page
├── components/
│   ├── single-<entity>/                          detail page (route :id)
│   │   └── tabs/<tab-name>/                       tabs of the detail page
│   ├── create-<entity>/                          create wizard (route create)
│   │   └── steps/<step-name>/
│   └── <verb>-<noun>-modal/                      modals owned by this feature
├── constants/   <name>.constant.ts + index.ts    columns, filters, tabs, options
├── interfaces/  <name>.interface.ts + index.ts   Ui* view models used only here
├── utils/       <name>.util.ts + index.ts        pure helpers used only here
└── index.ts                                      re-exports the page components
```

- Folders that hold many items are plural: `components/`, `constants/`, `interfaces/`, `utils/`, `services/`, `tabs/`, `steps/`. **Legacy:** `hosts/interface/`, `licenses/components/interface/`, and `ui/` placed at different depths.
- Feature-only services are rare. If state or HTTP logic is used by more than one component, it goes in `core/services/<entity>/`.

### 2.2 Where things go

| You are adding                                       | Put it in                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| HTTP calls for an entity                             | `core/services/<entity>/<entity>.service.ts`                                                  |
| API request/response types for that entity           | `core/services/<entity>/<entity>.interface.ts`                                                |
| A request DTO used by several features               | `core/dto/<entity>.dto.ts`                                                                    |
| Wizard or page state shared by several components    | `core/services/<entity>/<name>-state.service.ts`, provided on the wizard component if scoped to it |
| A page, a detail page, a wizard, a modal             | The feature folder, as in §2.1                                                                |
| UI used by two or more features                      | `shared/components/<name>/`                                                                   |
| A pure helper used by two or more features           | `shared/utils/<name>.util.ts`                                                                 |
| A type used by two or more features                  | `shared/interfaces/<name>.interface.ts`                                                       |
| An icon                                              | A `<symbol>` in `public/assets/icons/icons-sprite.svg`, plus a key in `SVG_ICONS`             |
| An environment-specific value (API keys, URLs)       | The BFF: `.env`, `.env.example`, `src/server/config/environment.config.ts`, and `/api/config` if the browser needs it (§14.3) |

### 2.3 Dependency direction (must)

```
features ──► layout ──► shared ──► core
    │                      ▲         ▲
    └──────────────────────┴─────────┘
```

- `core` **must not** import from `@features`, `@layouts` or `shared/components`. Importing `@shared/utils`, `@shared/interfaces` and `@shared/constants` is allowed.
- `shared` **must not** import from `@features`. If a shared component needs feature code, the code was in the wrong place; move it to `shared` or `core`.
- A feature **must not** import from another feature. If a second feature needs something, move it to `shared`.
- Only `app.routes.ts` imports page components from the `@features` barrel.

---

## 3. Naming conventions

### 3.1 Casing at a glance

| Thing                                         | Convention                                         | Example                                                  |
| --------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------- |
| Files and folders                             | kebab-case                                         | `edit-install-date-modal/`                               |
| Classes, interfaces, type aliases, enums      | PascalCase                                         | `HostsService`, `UiLicense`, `SortOrder`                 |
| Variables, functions, methods, signals        | camelCase                                          | `selectedRows`, `formatDateOnly()`                       |
| Module-level and exported constants           | SCREAMING_SNAKE_CASE                               | `LICENSE_COLUMNS`, `SEARCH_MIN_LENGTH`                   |
| Constants declared inside a class             | SCREAMING_SNAKE_CASE with `readonly`               | `private readonly RECONNECT_DELAY_MS: number = 3000;`    |
| Enum members                                  | SCREAMING_SNAKE_CASE                               | `SortOrder.ASC`, `SocketActions.RASPI_REBOOT`            |
| Private members of services and stores        | `_camelCase`                                       | `_http`, `_baseUrl`, `_cache`, `_hostDetails`            |
| Private members of components and directives  | camelCase, **no** underscore                       | `private hostsService`, `private destroyRef`             |
| Observables and Subjects                      | camelCase + `$`                                    | `searchTerm$`, `refreshTrigger$`                         |
| Functional guards, interceptors, schemas      | camelCase + kind                                   | `authGuard`, `authInterceptor`, `hostFormSchema`         |
| Generic type parameters                       | `T`, or `T` + PascalCase                           | `T`, `TResponse`, `TRow`                                 |
| Component selectors                           | `app-` + the file name                             | `app-stats-card` for `stats-card.component.ts`           |
| Directive selectors                           | `[app` + PascalCase] attribute                     | `[appCopy]`, `[appCopyIcon]`                             |
| Pipe names                                    | camelCase                                          | `fileSize`, `contentDuration`                            |
| CSS classes                                   | BEM in kebab-case                                  | `stats-card__value--up`                                  |
| `data-testid`                                 | kebab-case, prefixed with the component file name  | `confirmation-modal-actions`                             |
| Route paths                                   | kebab-case, plural for collections                 | `/media-library`, `/hosts/:id`, `/hosts/create`          |
| Query-string keys                             | camelCase                                          | `?tab=…&channelId=…&returnUrl=…`                         |
| API paths                                     | `/api/` + kebab-case plural                        | `/api/device-statuses`                                   |
| Storage keys                                  | `ntv_` + snake_case                                | `ntv_impersonation`, `ntv_user_traits`                   |
| Environment variables                         | SCREAMING_SNAKE_CASE, vendor first                 | `AUTH0_CLIENT_ID`, `GOOGLE_MAPS_API_KEY`                 |
| Git branches                                  | `<type>/<ticket>-<short-kebab-desc>`               | `feature/ntv-505-edit-host-modal`                        |

### 3.2 File names

The pattern is `<kebab-name>.<kind>.ts`. Use a **singular** kind suffix.

| Kind                   | Pattern                                 | Example                                  |
| ---------------------- | --------------------------------------- | ---------------------------------------- |
| Component              | `<name>.component.{ts,html,scss,spec.ts}` | `stats-card.component.ts`              |
| Service                | `<name>.service.ts`                     | `hosts.service.ts`                       |
| State service          | `<name>-state.service.ts`               | `create-host-state.service.ts`           |
| Signal store           | `<name>.store.ts`                       | `impersonation.store.ts`                 |
| Interfaces / types     | `<name>.interface.ts`                   | `hosts.interface.ts`                     |
| DTOs                   | `<name>.dto.ts`                         | `playlist.dto.ts`                        |
| Constants              | `<name>.constant.ts`                    | `table.constant.ts`                      |
| Utils                  | `<name>.util.ts`                        | `format-date.util.ts`                    |
| Enums                  | `<name>.enum.ts`                        | `toolbar-action.enum.ts`                 |
| Signal Forms schema    | `<name>.schema.ts`                      | `host-form.schema.ts`                    |
| Injection token        | `<name>.token.ts`                       | `map-controls.token.ts`                  |
| Guard                  | `<name>.guard.ts`                       | `role.guard.ts`                          |
| Interceptor            | `<name>.interceptor.ts`                 | `auth.interceptor.ts`                    |
| Directive / pipe / validator | `<name>.directive.ts` / `.pipe.ts` / `.validator.ts` | `copy.directive.ts`         |
| Barrel                 | `index.ts`                              |                                          |
| Spec                   | Next to the file: `<file>.spec.ts`      | `hosts.service.spec.ts`                  |

Rules:

- **The class name must match the file name.** For example, `FileSizePipe` goes in `file-size.pipe.ts`, and `ChannelCreationStateService` goes in `channel-creation-state.service.ts`.
- **Name a util file after its main export.** For example, `copyToClipboard` goes in `copy-to-clipboard.util.ts`.
- **Legacy:** `.interfaces.ts` (33 files), `.constants.ts` (51), `.utils.ts` (14), `auth-guard.ts`, and `dummyData.constants.ts`. Do not rename them in unrelated PRs. New files use the singular forms.
- Spelling matters, because these names show up in import paths forever. **Legacy typos:** `player.interfce.ts`, `reports.contants.ts`, `hosts/index,.ts`.

### 3.3 Classes, interfaces and types

| Kind                               | Pattern                                                                   | Example                                                     |
| ---------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Component / service / pipe / directive / store | `<Name>Component`, `<Name>Service`, `<Name>Pipe`, `<Name>Directive`, `<Name>Store` | `HostsComponent`, `ImpersonationStore`          |
| Raw backend shape                  | `Api<Entity>`                                                             | `ApiLicense`, `ApiHostLocation`                             |
| View model used by templates       | `Ui<Entity>` (not `UI…`)                                                  | `UiPlaylistScreen`. **Legacy:** `UILicense`                 |
| Request body                       | `<Verb><Entity>Dto` (not `DTO`, `Request` or `Payload`)                   | `CreateHostDto`, `UpdateUserDto`, `AssignPlaylistLicensesDto` |
| Query params                       | `<Entity>QueryParams extends BaseQueryParams`                             | `LicenseQueryParams`                                        |
| Service cache union                | `<Entity>CacheType`, added to `DashboardCacheType`                        | `HostCacheType`                                             |
| Response envelopes                 | `ApiGetAllResponse<T>`, `ApiSingleResponse<T>`, `PaginatedResponse<T>`    | Defined in `core/services/interfaces/pagination.interface.ts` |
| Config / options objects           | `<Thing>Config`, `<Thing>Options`                                         | `FetchBatchOptions`, `StepperConfig`                        |
| A single dropdown option           | `<Thing>Option` (singular)                                                | `TimezoneOption`                                            |
| String-literal unions              | A PascalCase noun                                                         | `WebSocketConnectionState`, `CreateHostSubmitPhase`         |
| Enums                              | A singular PascalCase noun                                                | `SortOrder`, `ToolbarAction`                                |

- Do not use an `I` prefix, an `Interface` suffix, or a `Model` suffix.
- Do not reuse a class name that already exists elsewhere. **Legacy:** there are two `LicensesComponent` classes, two `LicensesService` classes, and two `SettingsComponent` classes.

### 3.4 Variables, fields and signals

**Booleans must start with a verb prefix that says what kind of flag it is:**

| Prefix   | Meaning                         | Example                                         |
| -------- | ------------------------------- | ----------------------------------------------- |
| `is`     | State or status                 | `isLoading`, `isVisible`, `isStatsLoading`      |
| `show`   | Visibility of a UI element      | `showAnalytics`, `showDeleteConfirmationModal`  |
| `has`    | Presence or pagination          | `hasNextPage`, `hasChanges`                     |
| `can`    | Permission or enablement        | `canSave`, `canSubmit`                          |
| `should` | A decision the code will act on | `shouldReconnect`                               |

- Name modal visibility `show<Name>Modal`. Do not use `isXModalOpen` or `deleteModalVisible`.
- Name loading flags `isLoading` or `is<Thing>Loading`. Do not use bare `loading`.

**Other names:**

- **Signals** are plain nouns, with no `Signal` suffix and no `$`. Examples: `selectedRows`, `totalCount`, `pickedDate`.
- **Computed signals** describe the derived value: `filteredLicenses`, `selectedCount`, `currentTabConfig`, `isEmpty`, `canSave`.
- **Read-only exposure** of a private writable signal in a service or store uses `_name` for the writable and `name` for the read-only view:
  ```ts
  private readonly _hostDetails = signal<HostDetails>(EMPTY_HOST_DETAILS);
  public readonly hostDetails = this._hostDetails.asReadonly();
  ```
- **Refresh triggers** are counter signals named `refreshTrigger`, of type `signal<number>`, incremented to refetch.
- **Template references** use the same name for the `#ref` and the field: `#subNavBarContent` pairs with `subNavBarContent = viewChild<TemplateRef<void>>('subNavBarContent')`.
- **Template-exposed constants** are re-bound under a camelCase name: `protected readonly icons = SVG_ICONS;`, `protected readonly columns = HOST_COLUMNS;`.
- **SSR flag:** `private readonly isBrowser: boolean = isPlatformBrowser(inject(PLATFORM_ID));`
- **Timer handles:** `private pollTimer: ReturnType<typeof setInterval> | null = null;`
- **Collections** are plural (`licenses`, `selectedIds`). Lookups end in `Map` (`filterCheckedMap`).

### 3.5 Methods and functions

| Prefix                                | Use for                                                                    | Example                                      |
| ------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------- |
| `on<Event>`                           | Template event handlers. Mirror the output name.                           | `(selectionChange)="onSelectionChange($event)"` |
| `open<X>Modal` / `close<X>Modal`      | Modal visibility                                                           | `openDeleteModal()`, `closeBulkDeleteModal()` |
| `toggle<X>`                           | Flipping a boolean                                                         | `toggleAnalytics()`                          |
| `load<X>`                             | A component method that calls a service and writes the result into signals | `loadHosts()`, `loadStats()`                 |
| `get<X>`                              | Service HTTP reads, or pure getters that return a value                    | `getAll()`, `getById()`, `getFieldErrorMessage()` |
| `create` / `update` / `delete` / `bulkDelete` / `assign<X>` | Service mutations                                    | `bulkDelete(ids)`                            |
| `set<X>` / `clear<X>` / `reset<X>`    | Writing to state                                                           | `setBreadcrumb()`, `clearCache()`            |
| `map<X>To<Y>` / `to<X>`               | Pure transforms                                                            | `mapHostToUi()`, `toValidDate()`             |
| `build<X>`                            | Assembling a config, params or payload                                     | `buildQueryParams()`, `buildSharedGraphConfig()` |
| `format<X>`                           | Producing display strings                                                  | `formatDateOnly()`                           |
| `resolve<X>`                          | Choosing a value from several inputs                                       | `resolveFilterChipColor()`                   |
| `is<X>` / `has<X>` / `can<X>`         | Boolean-returning functions and type guards                                | `isApiErrorWithMessage(value): value is …`   |
| `init<X>`                             | One-time wiring, usually called from the constructor                       | `initLicensesStream()`                       |
| `with<X>`                             | RxJS operator factories                                                    | `withLoading()`, `withMinimumDuration()`     |
| `provide<X>`                          | Provider factories                                                         | `provideEnvironmentInitializer()`            |
| `<name>Validator` / `create<Name>AsyncValidator` | Form validator factories                                        | `nameCharValidator()`                        |

- Use `load`, not `fetch`, in components. Use `init`, not `initialize` or `setup`.
- Use `handle<X>` only for private internal logic, never for a template binding.

### 3.6 Inputs and outputs

- **Inputs** are nouns or boolean-prefixed names, with no `Input` suffix and no underscore. Use an `alias` only to match a DOM attribute or a directive selector, for example `input<string>('', { alias: 'data-testid' })`.
- **Outputs** are camelCase with **no `on` prefix**. The name is a present-tense event (`confirm`, `cancel`, `save`, `actionClick`, `selectionChange`). Use a past participle only when the event reports something that finished (`contentAdded`, `imageGenerated`).
  - Name the close event of a modal `modalClose`. Do not use `closed`, `closeModal` or `closeRequested`.
  - Use `<prop>Change` for value changes. This is also what `model()` generates.
  - Use `<thing>Click` for click events, not `<thing>Clicked`.
- **Handlers** in the parent mirror the output: `(modalClose)="onModalClose()"`.

### 3.7 Constants

- SCREAMING_SNAKE_CASE, with an explicit type (§4.1), and prefixed with the feature when they live in a feature folder (`DEALER_DEFAULT_SORT`, not `DEFAULT_SORT`).
- Suffix by category:

| Category                  | Suffix / prefix             | Example                                      |
| ------------------------- | --------------------------- | -------------------------------------------- |
| Table columns             | `_COLUMNS`                  | `ADVERTISERS_COLUMNS`                        |
| Dropdown / filter options | `_OPTIONS`, `_FILTER_…`     | `DEALER_FILTER_OPTIONS`                      |
| Lookup maps               | `_MAP`                      | `LICENSE_STATUS_FILTER_MAP`                  |
| Config objects            | `_CONFIG`                   | `DEFAULT_STEPPER_CONFIG`                     |
| Tabs / steps / actions    | `_TABS`, `_STEPS`, `_ACTIONS` | `EDIT_HOST_TABS`                           |
| Page size                 | `_LIMIT` (matches the API's `limit`) | `CHANNELS_PAGE_LIMIT`               |
| Defaults / bounds         | `DEFAULT_`, `MAX_`, `MIN_`  | `MAX_THUMBNAIL_SIZE_BYTES`                   |
| Durations                 | **Must** include the unit: `_MS`, `_SECONDS` | `SEARCH_DEBOUNCE_MS`, `HOVER_PREVIEW_DELAY_MS` |
| Regex                     | `_PATTERN`                  | `EMAIL_WITH_TLD_PATTERN`                     |
| User-facing text          | `_MESSAGE`, `_LABEL`        | `INVALID_NAME_CHARS_MESSAGE`                 |
| Storage keys              | `_STORAGE_KEY`              | `IMPERSONATION_STORAGE_KEY = 'ntv_impersonation'` |
| Placeholder data until the API exists | `DUMMY_` prefix, gated by a `USE_DUMMY_DATA` flag | `DUMMY_CHANNEL_CONTENTS`  |
| Test fixtures (specs only) | `MOCK_` prefix             | `MOCK_LICENSE`                               |

- Define a shared value **once**, in `shared/constants/`. **Legacy:** `SEARCH_DEBOUNCE_MS` is declared in three files, with values 300 and 500.

### 3.8 Keys and identifiers

- **Cache keys** are `<methodName>-<args>`, for example `getAll-${JSON.stringify(params ?? {})}` and `getById-${id}`. Because the id always ends the key, `clearCache(id)` can remove matching entries by the `-${id}` suffix.
- **Storage keys** are `ntv_<snake_case>`, declared once as a `*_STORAGE_KEY` constant. Do not use inline string literals. **Legacy:** `nctv_theme`, `draft`, `skipHostSwitchConfirmation`, `media-library-view-preference`.
- **Logger context** is the exact class name: `Logger.error('MediaLibraryComponent', …)`, not `'MediaLibrary'`.

---

## 4. TypeScript

### 4.1 Adding types to variables

The team's direction, shown in recent cleanup commits such as "added types" and "added proper types on inputs", is **explicit types everywhere except local variables**.

| Declaration                                                              | Rule                                                        | Example                                                      |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------ |
| Exported or module-level constant                                        | **Must** annotate, even primitives                          | `export const SEARCH_MIN_LENGTH: number = 3;`                |
| Constant that uses `as const`                                            | Skip the annotation; the literal type is the point          | `export const DEALER_DEFAULT_SORT = { field: 'createdAt', order: 'desc' } as const;` |
| Class field initialised with a literal                                   | **Must** annotate                                           | `private readonly _baseUrl: string = '/api/blocks';`         |
| `signal`, `computed`, `linkedSignal`, `input`, `input.required`, `model`, `output` | **Must** pass the generic                       | `signal<boolean>(false)`, `computed<number>(() => …)`, `output<void>()` |
| `viewChild` / `contentChild` with a string ref                           | **Must** pass the generic                                   | `viewChild<TemplateRef<void>>('subNavBarContent')`           |
| `viewChild` with a component class                                       | Inferred                                                    | `viewChild(SearchbarComponent)`                              |
| `inject()`                                                               | Inferred                                                    | `private readonly _http = inject(HttpClient);`               |
| `new Map` / `new Set` / `new Subject`                                    | **Must** pass the generic                                   | `new Map<string, Observable<HostCacheType>>()`               |
| Function and method parameters                                           | **Must** annotate                                           | `(id: string, data: UpdateHostDto)`                          |
| Function and method return types                                         | **Must** annotate, including `: void`; constructors excepted | `public onSave(): void`, `export function withLoading<T>(…): MonoTypeOperatorFunction<T>` |
| Local `const` / `let`                                                    | Inferred, unless inference is too wide                      | `const rows = this.selectedRows();` but `const ids: string[] = [];` and `let cursor: string \| null = null;` |
| Callback parameters                                                      | Inferred from context, except error parameters (§12)        | `.map((row) => row.id)`, `catchError((error: unknown) => …)` |

```ts
// ✅
public isStatsLoading = signal<boolean>(false);
public codeLength = input<number>(6);
protected hasMore = computed<boolean>(() => this.hosts().length < this.totalCount());
const BLOCKS_TAB_QUERY_VALUE: string = 'blocks';

// ❌
public isStatsLoading = signal(false);
public codeLength = input(6);
protected hasMore = computed(() => this.hosts().length < this.totalCount());
const BLOCKS_TAB_QUERY_VALUE = 'blocks';
```

### 4.2 Interfaces, types and enums

- Use **`interface`** for object shapes: API records, DTOs, view models, configs.
- Use **`type`** for unions, aliases and utility-type compositions:
  ```ts
  export type WebSocketConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';
  export type CreateLicenseDto = Omit<ApiLicense, 'id' | 'screenshot'>;
  export type UpdateHostDto = Partial<CreateHostDto>;
  ```
- **Prefer string-literal unions to enums** in new code. When you need both a runtime list and a type, derive the type from an `as const` array:
  ```ts
  export const IMAGE_FILE_TYPES = ['image/png', 'image/jpeg', 'image/jpg'] as const;
  export type ImageFileType = (typeof IMAGE_FILE_TYPES)[number];
  ```
  Existing enums (`SortOrder`, `ViewType`, `ToolbarAction`, …) remain valid. Do not use `const enum`.
- DTOs are **interfaces, never classes**. There is no runtime validation; TypeScript types are trusted at the boundary.
- **Nullability:**
  - `Api*` interfaces mirror the backend exactly, so a field the API sends as `null` is `field: T | null`.
  - Use `field?: T` only when the key can be missing (optional DTO fields, partial updates).
  - Do not write `?: T | null` unless the API really does both.

### 4.3 `any`, `unknown`, casts and assertions

- **`any` is not allowed.** Use `unknown` and narrow it, or write the real type. If a backend contract truly forces `any`, put the reason on the same line:
  ```ts
  items: any; // Backend expects stringified JSON of mixed content/block items.
  ```
- Narrow `unknown` with `instanceof HttpErrorResponse`, `typeof`, or a named type guard:
  ```ts
  export function isApiErrorWithMessage(value: unknown): value is ApiErrorWithMessage { … }
  ```
- Use `as` casts only at real boundaries (DOM events, third-party callbacks). Never use the angle-bracket form `<T>x`.
- Avoid non-null `!`. If a view query always exists, use `viewChild.required(...)`. Otherwise check for it:
  ```ts
  const content = this.subNavBarContent();
  if (content) this.subNavbarService.setContent(content);
  ```
- Do not use `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`. None appear in the codebase, so keep it that way.
- Use `satisfies` when you want type checking without widening a constant.

### 4.4 Access modifiers

Write a modifier on **every** class member, including `public`.

| Member                                                                   | Modifier                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `input()`, `input.required()`, `model()`, `output()`                     | `public`; Angular's `strictInputAccessModifiers` requires it |
| Signals, computed signals, constants and handlers used **only by the template** | `protected`                                           |
| Injected dependencies, internal state, private helpers                   | `private`                                                    |
| A service's or store's API                                               | `public`                                                     |
| Lifecycle hooks                                                          | `public ngOnInit(): void`                                    |
| Fields never reassigned                                                  | Add `readonly`. **Must** for service dependencies, endpoints and caches; **should** elsewhere |

**Legacy:** older components mark template members `public`. That still compiles. Use `protected` in new code.

### 4.5 Functions

- **Class methods** use method shorthand. Use an arrow-function property only when a stable `this` is needed for `addEventListener` / `removeEventListener`:
  ```ts
  private readonly beforeUnloadHandler = (event: BeforeUnloadEvent): void => { … };
  ```
- **Standalone helpers** are `export function name(…): ReturnType { … }`. Do not use `export const fn = () =>` for helpers.
- **Angular functional APIs** are typed consts:
  ```ts
  export const authGuard: CanMatchFn = (route, segments) => { … };
  export const authInterceptor: HttpInterceptorFn = (req, next) => { … };
  ```
- **Callbacks** are arrow functions with parenthesised parameters (`(row) => row.id`). Prettier enforces the parentheses.
- **`async`/`await`** is for APIs that are natively Promise-based: Filestack, the clipboard, the Maps loader, file and video probing, and the BFF. **Never** convert `HttpClient` calls to Promises. `firstValueFrom` is used only in app initialisers.

### 4.6 Control flow

**Single-statement `if` and `else` bodies go without braces**, on one line when Prettier allows it. Use braces only when the body has more than one statement. Several cleanup commits made this team decision (§B).

```ts
// ✅
if (!this.canNavigateToUserDetails()) return;
if (totalSeconds < 60) return `0:${pad(totalSeconds)} secs`;
if (filter === 'assigned')
    return rows.filter((row) => (row.assignedLicenses?.length ?? 0) > 0);   // Prettier-wrapped is fine

if (!id) {
    this._cache.clear();
    return;
}

// ❌
if (!this.canNavigateToUserDetails()) {
    return;
}
if (!this.canNavigateToUserDetails()) { return; }
```

- Use early returns rather than nested `if` blocks.
- `switch` statements must not fall through (`noFallthroughCasesInSwitch`).

### 4.7 Null handling and placeholders

- Use `?.` for optional access.
- Use **`??` for fallbacks**. Use `||` only when an empty string or `0` should also fall through, for example `host.notes?.trim() || '—'`.
- The **empty-cell placeholder is the em dash `'—'`**. Do not use `'--'`, `'-'` or `'N/A'` in new code.

### 4.8 Immutability

- Use `const` by default and `let` only when you reassign. `var` is not allowed.
- **Never mutate a signal's value in place.** Use `.set()` to replace the value and `.update()` with spread, `map` or `filter` to derive a new one:
  ```ts
  this._hostDetails.update((details) => ({ ...details, ...patch }));
  this.uploads.update((current) => [...current, upload]);
  this._steps.update((steps) => steps.map((step, i) => ({ ...step, active: i === index })));
  ```

### 4.9 What `tsconfig` enforces

`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `isolatedModules`, `strictTemplates`, `strictInjectionParameters`, `strictInputAccessModifiers` and `typeCheckHostBindings` are all on. In practice:

- Access index signatures and `Record`s with brackets: `params['id']`, `errors?.['required']`, `process.env['PORT']`, `FILE_ICONS['pdf']`.
- Every branch of a function that returns a value must return. Write `return undefined;` explicitly.
- Subclass members need `override`.
- Type-only re-exports use `export type { … }`.
- Template-bound members cannot be `private`.

---

## 5. Imports and exports

### 5.1 Import groups (must)

Group imports under these **exact** header comments, in this order. Put a **blank line between groups** and include only the groups you use.

```ts
/** Angular Imports */
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { HostsService } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { Logger, withLoading } from '@shared/utils';

/** Feature Imports */
import { EditLicenseAliasModalComponent } from '@features/licenses/components/edit-license-alias-modal/edit-license-alias-modal.component';

/** Layout Imports */
import { MainLayoutStore } from '@layouts/main-layout/main-layout.store';

/** Local Imports */
import { HOST_COLUMNS } from './constants';
import { UiHost } from './interfaces';
```

- **Title Case** is required ("Imports", not "imports"), and so is the exact spelling: `Third Party`, not `Third-Party`. **Legacy:** `/** Angular imports */`, `/** Component imports */`, `/** Angualr imports */`.
- `rxjs` and `@angular/*` packages go under **Angular Imports**.
- The blank lines are required. `prettier-plugin-organize-imports` sorts within each blank-line-separated block. Without the blank lines it merges the groups and leaves the headers orphaned.
- On the BFF use `/** Node Imports */`, `/** Express Imports */`, `/** Third Party Imports */` and `/** Local Imports */`.
- The header rule applies to **every** `.ts` file, including utils, constants and interfaces, not only components.

### 5.2 Path aliases (must)

| Alias                     | Maps to                                |
| ------------------------- | -------------------------------------- |
| `@core`, `@core/*`        | `src/app/core`                         |
| `@shared`, `@shared/*`    | `src/app/shared`                       |
| `@features`, `@features/*` | `src/app/features`                    |
| `@layouts`, `@layouts/*`  | `src/app/layout` (the folder is singular) |

- **Never** use `../` to leave your own feature or top-level folder. Relative paths (`./`, `../`) are only for files within the same feature, or the same `core/services` subtree.
- There is **no `@env` alias** and no `src/environments`. Runtime configuration comes from `EnvironmentService` (§14.3).

### 5.3 Barrels

- Every folder imported from outside has an `index.ts` that re-exports it with `export * from './x';`. Use `export type { … }` for type-only exports.
- Import from the **nearest barrel**: `@core`, `@core/dto`, `@shared/utils`, `@shared/constants`, `@shared/interfaces`, `@shared/components`.
- Import a file directly only to break a circular barrel import (Angular error **NG0919**). Leave a `//` comment saying why:
  ```ts
  // Direct path, not the `@shared/components` barrel — the barrel re-exports this file's consumer (NG0919).
  ```
- **Named exports only.** `export default` is not allowed.

---

## 6. JSDoc and comments

### 6.1 What must be documented

| Declaration                                                              | Required                                       | Form                                                         |
| ------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------ |
| Service and store classes                                                | **Must**                                       | Multi-line: a summary, `@remarks`, and `@example` with a fenced code block |
| Shared component classes                                                 | **Should**                                     | A summary and a `@example` template snippet                  |
| Feature component classes                                                | Optional                                       |                                                              |
| Every field: `inject`, signal, computed, input, output, model, view query, plain field | **Must**                         | A one-line `/** … */`                                        |
| Every method: public, protected and private                              | **Must**                                       | A summary, then `@param` for each parameter, and `@returns` unless the return type is `void` |
| Lifecycle hooks                                                          | **Must**                                       | One line saying what the hook does in this class             |
| Constructor                                                              | No JSDoc. Put a `//` comment above each `effect()` explaining why it exists. |                              |
| Exported functions (utils, guards, interceptors)                         | **Must**                                       | Like methods; add `@example` for anything non-trivial        |
| Exported constants                                                       | **Must**                                       | One line, plus `@remarks` when the value needs justifying    |
| Interfaces and type aliases                                              | **Must** on the declaration                    | One line                                                     |
| Interface properties                                                     | **Must** for `Ui*`, `*Dto`, `*QueryParams`, `*Config`; **should** for `Api*` when the name alone doesn't explain units, formats, nullability or backend quirks | One line |
| Enum members                                                             | When the value isn't self-explanatory          | One line                                                     |

### 6.2 Format

```ts
/**
 * Retrieves a single page of cities along with whether more pages follow.
 *
 * @remarks
 * Backs the infinite-scroll City autocomplete. The unfiltered first page is cached per page
 * size, since every autocomplete requests exactly that page on open — the same rationale as
 * {@link getCities}.
 *
 * @param page - 1-based page number.
 * @param limit - Page size.
 * @param search - Optional partial city name; bypasses the cache when present.
 * @returns Observable of the page's cities plus the `hasNextPage` flag.
 */
public getCitiesPage(page: number, limit: number, search?: string): Observable<CitiesPage> { … }
```

- **Summary first.** Write a capitalised sentence that ends with a period. Methods start with a third-person verb ("Retrieves", "Handles", "Maps", "Opens", "Clears").
- **Leave a blank ` *` line** between the summary and the tags. Do not put blank lines between `@param` and `@returns`.
- **`@param name - description`**: always include the hyphen and **never** a `{Type}`; TypeScript already states the type.
- **`@returns description`**: no `{Type}`. **Omit it for `void`.**
  - Observable returns: "Observable of …" or "Observable emitting …".
  - Boolean returns: "True when …".
- **`@remarks`** is for *why*: constraints, backend quirks, design decisions and gotchas. It goes on its own line, with the text below.
- **`{@link member}`** cross-references other members or constants.
- **`@example`**:
  - Services and utils: a fenced code block.
  - Shared components: an `<app-…>` usage snippet.
- **Backticks** around code identifiers, routes and values.
- **Opening words by declaration kind:**

| Declaration      | Starts with                       | Example                                                                |
| ---------------- | --------------------------------- | ---------------------------------------------------------------------- |
| Boolean          | `Whether …`                       | `/** Whether the bulk delete confirmation modal is open. */`           |
| Output           | `Emits when …` / `Emits the …`    | `/** Emits when the modal is dismissed via its close control. */`      |
| State signal     | A noun phrase or `Current …`      | `/** Hosts shown in the table. */`                                     |
| Injected service | What it is used for               | `/** Projects page actions into the sub-navbar. */`. Not `/** Cdr */`. |
| Service class    | `Service for …`                   | `/** Service for managing license API operations … */`                 |

**Allowed tags:**
- `@param`, `@returns`, `@remarks` and `@example`.
- `@template`, for generic utils.
- `@deprecated`, which must name the replacement.
- `@throws`, only for functions that actually throw. This is mainly the BFF and `EnvironmentService.config`.

**Not allowed:**
- `@public`, `@private`, `@protected`: TypeScript already states visibility.
- `@description`: the summary *is* the description.
- `@definition` and `@note`: not JSDoc tags.
- `@type {T}`, `@property`, `@interface`: TypeScript already states these.
- `@return`: spell it `@returns`.

```ts
// ❌ Legacy variants — do not copy
/**
 * @public
 * @description Updates the active tab index when the user switches tabs
 * @param {number} index - New tab index
 * @returns {void}
 */

// ✅
/**
 * Updates the active tab when the user switches tabs.
 *
 * @param index - Index of the tab that was selected.
 */
public onTabChange(index: number): void { … }
```

### 6.3 Other comments

- **`//` comments explain *why*, never *what*.** Good uses: workarounds, timing, pantry quirks, Figma rationale, numbered steps in a long method (`// 1. Player UI / Server Versions`). Start them with a capital letter.
  ```ts
  // Defer emissions to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError (NG0100)
  delay(0),
  ```
- **TODOs** are written `// TODO: <sentence>`, ideally with the ticket: `// TODO(NTV-672): replace with POST /api/dealers/:id/impersonate-sessions`. `FIXME` and `HACK` are not used.
- **No commented-out code.** Git keeps the history.
- **Section dividers** are optional and only for very long classes. Use one style only: `/** ===== Modal State ===== */`. Do not use `// ───`, `//-----//` or `// #region`.
- **HTML comments** are Title Case labels for major regions and every modal (`<!-- Bulk Delete Confirmation Modal -->`). An explanatory sentence is fine when the markup needs one: `<!-- Channel tab: stays mounted so its state and in-flight requests survive tab switches -->`.
- **SCSS comments:**
  - Use `//` for one-liners.
  - Put a `/** … */` block above **every** `::ng-deep` saying which pantry internal it targets and why.
  - Figma references are encouraged: `// Figma "Size Container": #FAFAFA, 1px #E5E7EB, radius 10, 56px tall`.

---

## 7. Components

### 7.1 Decorator

```ts
@Component({
    selector: 'app-edit-install-date-modal',
    imports: [Modal, Button, DatePicker],
    templateUrl: './edit-install-date-modal.component.html',
    styleUrl: './edit-install-date-modal.component.scss',
})
export class EditInstallDateModalComponent { … }
```

- **Key order:** `selector`, `imports`, `templateUrl`, `styleUrl`, `host`, `providers`.
- **Do not set `changeDetection`.** Angular 22 defaults to OnPush, and the app is zoneless and signal-driven. **Never** add `ChangeDetectionStrategy.Eager`.
  - **Legacy:** 106 components carry `Eager` from the v22 migration. Remove it when you work in such a component, after checking that the component's rendered state is all signals.
- **Do not set `standalone: true`.** It has been the default since Angular 19. **Legacy:** 77 files still set it.
- Always use `templateUrl` and `styleUrl` (singular). Do not use inline templates, inline styles or `styleUrls`.
- **Host bindings and listeners** go in `host: {}`, not in `@HostBinding` or `@HostListener`:
  ```ts
  host: {
      '[class.stats-card--clickable]': 'clickable()',
      '[style.width]': 'width()',
      '(click)': 'onCardClick()',
      '(document:keydown.escape)': 'onEscape()',
  },
  ```
- **Component `providers`** are only for:
  - `NG_VALUE_ACCESSOR` on a ControlValueAccessor (CVA)
  - wizard-scoped state services
  - `DatePipe`
- `ViewEncapsulation.None` is only for DOM that third-party libraries render (Leaflet controls).
- Do not use `ChangeDetectorRef`, `NgZone`, `markForCheck` or `detectChanges` in new code. The app is zoneless and signals schedule rendering.

### 7.2 Signal-based APIs only (must)

| Use                                                                                  | Not                                       |
| ------------------------------------------------------------------------------------ | ----------------------------------------- |
| `input<T>()`, `input.required<T>()`                                                  | `@Input()`                                |
| `output<T>()`                                                                        | `@Output()` with `EventEmitter`           |
| `model<T>()`                                                                         | an `@Input()` + `@Output() xChange` pair  |
| `viewChild<T>()`, `viewChild.required<T>()`, `viewChildren()`, `contentChild()`, `contentChildren()` | `@ViewChild`, `@ContentChildren` |
| `inject(X)`                                                                          | constructor parameters                    |
| `computed()` / `effect()` on input signals                                           | `ngOnChanges`                             |

### 7.3 Member order

```ts
export class HostsComponent implements OnInit, AfterViewInit, OnDestroy {
    // 1. Injected dependencies
    // 2. Inputs, then models
    // 3. Outputs
    // 4. View and content queries
    // 5. Template constants (spritePath, icons, columns)
    // 6. State signals
    // 7. Computed signals and linkedSignals
    // 8. Plain fields (non-rendered scratch state only)
    // 9. constructor() — effects, afterNextRender, stream wiring
    // 10. Lifecycle hooks, in Angular's order: ngOnInit → ngAfterViewInit → ngOnDestroy
    // 11. Public and protected methods (template handlers)
    // 12. Private helpers — may sit directly below the method that uses them
}
```

- Within groups 6 and 7, keep a signal next to the computed values that derive from it, grouped by feature.
- Do not declare fields after the constructor or between methods.

### 7.4 Dependency injection

```ts
private hostsService = inject(HostsService);
private subNavbarService = inject(SubNavbarService);
private destroyRef = inject(DestroyRef);
private readonly isBrowser: boolean = isPlatformBrowser(inject(PLATFORM_ID));
```

- In **components and directives**, write `private camelCaseName = inject(Type)` with no underscore.
- In **services and stores**, write `private readonly _camelCaseName = inject(Type)`. See §10.
- Name the field after the type: `authService`, `subNavbarService`. Accepted short names: `router`, `route` (ActivatedRoute), `destroyRef`, `fb` (FormBuilder), `platformId`.
- If the template needs something from a service, expose a `computed` or a field rather than making the service `protected`.

### 7.5 Lifecycle

| Where               | What goes there                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `constructor()`     | `effect()`s, `afterNextRender()`, and stream wiring that doesn't depend on route data (`initLicensesStream()`) |
| `ngOnInit`          | Initial loads (`this.loadHosts()`), reading route params, setting the breadcrumb, socket connections     |
| `ngAfterViewInit`   | Sub-navbar projection                                                                                    |
| `ngOnDestroy` (or `destroyRef.onDestroy`) | Undoing shell side effects: `MainLayoutStore.clearBreadcrumb()`, `subNavbarService.clearContent()`, timers and observers |

### 7.6 Signals inside components

- **State** is `signal()`. **Derived state** is `computed()`. **Derived state the user can also override** is `linkedSignal()`.
- **`effect()`** is only for side effects: syncing to a non-signal API, resetting local state when a modal reopens, or measuring the DOM.
  - Create effects in the constructor.
  - Put a `//` comment above each one.
  - Wrap writes in `untracked()` when they must not create a dependency.
  ```ts
  constructor() {
      // Reopening for a different cell must not carry the previous row's pick over.
      effect(() => {
          if (this.isVisible()) this.pickedDate.set(null);
      });
  }
  ```
- **Do not** use an `effect()` to copy one signal into another. Use `computed()` or `linkedSignal()` instead.
- Plain mutable fields are only for state that is never rendered.

### 7.7 Recurring page patterns

**Sub-navbar projection.** Pages with actions in the sub-navbar:

```html
<!-- Content to be projected into the sub-navbar component -->
<ng-template #subNavBarContent> … </ng-template>
```

```ts
/** Template projected into the sub-navbar. */
protected subNavBarContent = viewChild<TemplateRef<void>>('subNavBarContent');

/** Projects the page actions into the sub-navbar. */
public ngAfterViewInit(): void {
    const content = this.subNavBarContent();
    if (content) this.subNavbarService.setContent(content);
}

/** Removes the projected sub-navbar content. */
public ngOnDestroy(): void {
    this.subNavbarService.clearContent();
}
```

**Breadcrumb on detail pages.** Set `'Fetching...'` first, then the entity name on success, then the raw id on error, and always clear it on destroy:

```ts
MainLayoutStore.setBreadcrumb('Fetching...');
// next:  MainLayoutStore.setBreadcrumb(host.businessName);
// error: MainLayoutStore.setBreadcrumb(this.hostId);
// ngOnDestroy: MainLayoutStore.clearBreadcrumb();
```

### 7.8 Full example

```ts
/** Angular Imports */
import { AfterViewInit, Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { HostsService } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { Logger, withLoading } from '@shared/utils';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';

/** Local Imports */
import { HOST_COLUMNS, HOSTS_PAGE_LIMIT } from './constants';
import { UiHost } from './interfaces';
import { mapHostToUi } from './utils';

@Component({
    selector: 'app-hosts',
    imports: [Button],
    templateUrl: './hosts.component.html',
    styleUrl: './hosts.component.scss',
})
export class HostsComponent implements OnInit, AfterViewInit, OnDestroy {
    /** Hosts API. */
    private hostsService = inject(HostsService);

    /** Projects page actions into the sub-navbar. */
    private subNavbarService = inject(SubNavbarService);

    /** Tears down subscriptions when the page is destroyed. */
    private destroyRef = inject(DestroyRef);

    /** Template projected into the sub-navbar. */
    protected subNavBarContent = viewChild<TemplateRef<void>>('subNavBarContent');

    /** Path to the global SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected readonly icons = SVG_ICONS;

    /** Column definitions for the hosts table. */
    protected readonly columns = HOST_COLUMNS;

    /** Hosts shown in the table. */
    protected hosts = signal<UiHost[]>([]);

    /** Total hosts matching the current filters, as reported by the API. */
    protected totalCount = signal<number>(0);

    /** Whether the hosts request is in flight. */
    protected isLoading = signal<boolean>(false);

    /** Whether the bulk delete confirmation modal is open. */
    protected showBulkDeleteModal = signal<boolean>(false);

    /** Whether more hosts exist beyond the loaded rows. */
    protected hasMore = computed<boolean>(() => this.hosts().length < this.totalCount());

    /** Loads the first page of hosts. */
    public ngOnInit(): void {
        this.loadHosts();
    }

    /** Projects the page actions into the sub-navbar. */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Removes the projected sub-navbar content. */
    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /** Opens the bulk delete confirmation for the selected rows. */
    protected openBulkDeleteModal(): void {
        this.showBulkDeleteModal.set(true);
    }

    /** Fetches the first page of hosts into the table signals. */
    private loadHosts(): void {
        this.hostsService
            .getAll({ page: 1, limit: HOSTS_PAGE_LIMIT })
            .pipe(
                withLoading(this.isLoading),
                catchError((error: unknown) => {
                    Logger.error('HostsComponent', 'Error fetching hosts:', error);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                this.hosts.set(response.data.map(mapHostToUi));
                this.totalCount.set(response.meta.pagination.totalCount);
            });
    }
}
```

---

## 8. Templates (HTML)

### 8.1 Control flow

- Use `@if`, `@else if`, `@else`, `@for`, `@empty`, `@switch`, `@let` and `@defer` only. **Never** use `*ngIf`, `*ngFor`, `ngSwitch`, `[ngClass]` or `[ngStyle]`.
- Every `@for` needs a `track`:
  - Prefer a stable id: `track item.id`.
  - Use `track $index` only for static lists and skeleton loops.
  - Use a composite key when ids can repeat: `track card.title + $index`.
- Use `@empty` for the empty state of a list.
- Use `@let` for a derived value used several times in one block: `@let isChecked = isRowSelected(folder.folderId);`.
- Use `@defer (on timer(0)) { … } @placeholder { … }` for heavy content that should not block the first render.
- **Always call signals:** `isLoading()`, `hosts()`. A missing `()` binds the function object, which is always truthy.
- Avoid calling methods in bindings that re-run every render. Use a `computed` or a pipe instead.

### 8.2 Bindings

| Need                     | Use                                                                         |
| ------------------------ | --------------------------------------------------------------------------- |
| Toggle a BEM modifier    | `[class.hosts__analytics--visible]="showAnalytics()"`                       |
| Dynamic modifier name    | `[class]="'content-list__action--' + action.key"`                           |
| Inline style / CSS variable | `[style.width.px]="width()"`, `[style.--block-color]="color()"`. Use kebab-case properties. |
| Attributes               | `[attr.href]`, `[attr.data-testid]`                                         |
| Two-way binding          | `[(selectedOptions)]` against a `model()` only                              |
| Events                   | `(click)="onX()"`. Trivial inline writes are fine: `(click)="showMenu.set(false)"` |

- Do not use the `async` pipe. Subscribe in the class and write to a signal.
- Built-in pipes (`date`, `number`, `uppercase`) and the shared pipes (`fileSize`, `contentDuration`, `colorClass`, `kebabCase`) are fine.

### 8.3 Layout and attribute order

```html
<ntv-button
    #createButton
    size="xl"
    variant="primary"
    class="hosts__create-btn"
    [disabled]="isLoading()"
    [class.hosts__create-btn--active]="showAnalytics()"
    (buttonClick)="onCreate()"
    data-testid="hosts-create-btn">
    Create Host
</ntv-button>
```

1. `#ref`
2. Static attributes, with `class` first
3. `[inputs]`
4. `[class.*]`, `[style.*]`, `[attr.*]`
5. `(outputs)`
6. `data-testid`, always last

Formatting:
- Put one attribute per line once the tag wraps.
- Keep the closing `>` on the last attribute line (Prettier `bracketSameLine`).
- **Self-close** elements that have no content: `<app-stats-card [statsData]="card" />`.

### 8.4 Recurring snippets

**Stats skeleton:**

```html
@if (isStatsLoading()) {
    @for (skeleton of [1, 2, 3]; track skeleton) {
        <app-stats-card [isLoading]="true" />
    }
} @else {
    @for (card of statsCards(); track card.title) {
        <app-stats-card [statsData]="card" />
    }
}
```

**Destructive confirmation.** Every delete or irreversible action goes through `app-confirmation-modal`:

```html
<!-- Bulk Delete Confirmation Modal -->
@if (showBulkDeleteModal()) {
    <app-confirmation-modal
        type="delete"
        title="Delete hosts?"
        confirmText="Delete"
        cancelText="Cancel"
        [isVisible]="showBulkDeleteModal()"
        [message]="bulkDeleteMessage()"
        [isLoading]="isDeleting()"
        (confirm)="onConfirmBulkDelete()"
        (cancel)="closeBulkDeleteModal()"
        (modalClose)="closeBulkDeleteModal()" />
}
```

### 8.5 Icons

Use the shared sprite, never inline `<path>` markup for an icon that exists or belongs in the sprite:

```html
<svg width="16" height="16">
    <use [attr.href]="spritePath + '#' + icons['close']"></use>
</svg>
```

- Access keys with brackets: `icons['close']`, not `icons.close`.
- **Legacy:** hard-coded `href="assets/icons/icons-sprite.svg#check"`, `xlink:href`, and `spritePath + '#chevron-right'`.
- To add an icon:
  1. Add a `<symbol id="kebab-name">` to `public/assets/icons/icons-sprite.svg`.
  2. Add `camelName: 'kebab-name'` to `SVG_ICONS` in `shared/constants/svg-icons.constants.ts`.
- Size icons with `width`/`height` attributes, or with the global `.icon-svg--sm|md|lg` classes.

### 8.6 `data-testid`

- **Must** go on every interactive element (buttons, inputs, links, toggles) and on every major container of new markup.
- Use kebab-case, prefixed with the component's file name: `edit-install-date-modal-save`, `single-host-profile-header`. Never include BEM `__` or `--`.
- Add them with the script, then rename any generic results:
  ```bash
  npm run inject:testid:dry   # preview
  npm run inject:testid       # write
  ```
  The script turns the prefix into `<file-name>-<identifier>-<tag-suffix>`. It does **not** handle `ntv-*` and `app-*` elements, so add those by hand. Rename meaningless generated IDs: `hosts-flex-div-4` should become `hosts-top-hosts-list`, and Tailwind-class IDs such as `data-testid="flex"` must go.
- Dynamic IDs concatenate: `[attr.data-testid]="'business-hours-open-' + i"`.

### 8.7 Pantry components

- Import the standalone classes from `'@ntv360/component-pantry'` into the component's `imports`.
- **Style pantry components through their inputs first** (`variant`, `size`, `rounded`, `color="custom" [customColor]="…"`). Use `::ng-deep` only when no input exists (§9.5).
- Use the app wrappers where they exist:
  - `app-confirmation-modal` over a hand-built `ntv-modal`
  - `app-table` / `app-table-panel` over `ntv-table`
  - `app-searchbar`, `app-button`, `app-tabs`

### 8.8 Accessibility

This codebase adds no `aria-*` attributes or roles by default. Appendix B records this as an open team decision.

---

## 9. Styling (SCSS, Tailwind, BEM)

### 9.1 BEM structure

- **One root block per component, named after the component file.** `edit-install-date-modal.component.scss` has the root block `.edit-install-date-modal`. Do not use shortened names like `.edit-dealer` for `edit-dealer-modal`, and do not add extra unrelated top-level blocks.
- Nest elements with `&__` and modifiers with `&--`.
- Keep nesting **3 levels or fewer**: block, then element, then modifier or pseudo-class.
- Express state as BEM modifiers (`&--active`, `&--selected`, `&--open`, `&--disabled`), not `.is-*` or bare `.active`.
- Toggle modifiers from the template with `[class.block__el--mod]`, or from the host with `host: { '[class.block--mod]': … }` together with `:host(.block--mod)`.

```scss
.edit-install-date-modal {
    @apply flex flex-col gap-6 p-6;

    &__header {
        @apply flex items-start justify-between gap-4;
    }

    &__close {
        @apply flex shrink-0 items-center justify-center text-accent-main transition-colors;

        &:hover {
            @apply text-accent-600;
        }
    }

    &--compact {
        @apply gap-4 p-4;
    }
}
```

### 9.2 Tailwind

- Write **Tailwind through `@apply` inside BEM selectors.** Templates carry BEM classes, not utility soup.
  - The one exception is a single layout utility on a wrapper that has no BEM element of its own.
- Use the scale (`gap-5`, `text-sm`) before arbitrary values. Arbitrary values (`text-[13px]`, `rounded-[10px]`) are fine for exact Figma specs.
- Raw CSS declarations are fine for things Tailwind cannot express: `grid-template-rows` animations, CSS custom properties and complex gradients.
- `styles.scss` provides global helpers. Use them rather than recreating them:
  - `.layout-spacing`, `.main-table-container`, `.main-btn`, `.btn-gradient`
  - `.icon-svg--*`, `.filter-chip*`
  - `.text-description`, `.custom-shadow`

### 9.3 Colors (must)

**Never hard-code a hex that `tailwind.config.js` already defines.** Use the token.

| Hex       | Token                                 |
| --------- | ------------------------------------- |
| `#091635` | `primary-main`                        |
| `#586176` | `primary-600`                         |
| `#D10334` | `accent-main`                         |
| `#8DCB2C` | `default-primary`                     |
| `#E5E7EB` | `gray-200` (Tailwind default palette) |

- In raw CSS, use `theme('colors.primary.main')`.
- Add a new brand color to `tailwind.config.js`, not to a component.
- Use the custom ramps first: `primary`, `accent`, `neutral`, `danger`, `success`, `warning`, `information`, and so on. Tailwind's `gray` and `slate` are acceptable for neutral UI chrome.

### 9.4 Dark mode

- The theme is a `dark` class on `<html>`. The navbar toggles it and stores the choice in `localStorage`; Tailwind uses `darkMode: 'class'`.
- `styles.scss` defines global dark tokens on `.dark`: `--dark-bg`, `--dark-surface`, `--dark-surface-hover`, `--dark-border`, and others.
- **Component dark styles** go in a single `:host-context(.dark)` block at the end of the SCSS file. They use those variables with a fallback:
  ```scss
  /* Global dark theme (html.dark) — darken the card regardless of the `variant` input. */
  :host-context(.dark) .stats-card {
      @apply shadow-none;
      background-color: var(--dark-surface, #1f2a44);
      border: 1px solid var(--dark-border, #343f59);
  }
  ```
- Do not add Tailwind `dark:` variants. The codebase standardised on `:host-context(.dark)`.

### 9.5 `:host`, `::ng-deep` and `!important`

- Use `:host { … }` for the component element's own layout (`@apply block w-full;`).
- **`::ng-deep` is allowed only to override pantry or third-party internals.** It must be:
  1. Scoped: under `:host` or inside the component's BEM block, never at the top level.
  2. Preceded by a `/** … */` comment naming the internal and the reason.
  ```scss
  /**
   * The pantry sizes the trigger from padding alone (~43px), which mismatches the 40px timezone
   * dropdown next to it. Pin it to the dropdown's `md` height.
   */
  :host ::ng-deep .date__picker--trigger {
      @apply h-10 min-h-[40px] py-0;
  }
  ```
- Use `!important` only to beat pantry specificity, and only inside such an override.

### 9.6 Responsive design

- Write **mobile-first** with Tailwind breakpoints inside `@apply`: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`.
- There is a custom `nav` breakpoint at 1280px. Keep it in sync with `navBreakpoint` in `navbar.component.ts`.
- Use raw `@media` only for what screens cannot express: orientation, `prefers-reduced-motion`, and aspect ratios. Use Tailwind's breakpoint values, not off-scale pixel values.

### 9.7 Animation

- Use CSS only (`@angular/animations` is not used).
- Use Tailwind transitions: `@apply transition-colors duration-200;`.
- Animate collapsible sections with `grid-template-rows: 0fr → 1fr` and `transition-[grid-template-rows]`.
- Respect `prefers-reduced-motion` for anything that moves.

### 9.8 Budgets

`angular.json` warns when a component's styles exceed 45 kB and fails the build at 60 kB. A component SCSS file near that limit should be split into child components.

---

## 10. Services and HTTP

### 10.1 Standard service

```ts
/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import { ApiHost, CreateHostDto, HostCacheType, HostQueryParams, UpdateHostDto } from './hosts.interface';

/**
 * Service for host API operations.
 *
 * @remarks
 * All requests go through the BFF proxy (`/api/hosts`), which forwards them to the backend.
 * Never hardcode the backend URL. Reads are cached per query through {@link SharedService.getCached};
 * every mutation clears the affected entries.
 *
 * @example
 * ```ts
 * private hostsService = inject(HostsService);
 * this.hostsService.getById(id).subscribe((host) => this.host.set(host));
 * ```
 */
@Injectable({ providedIn: 'root' })
export class HostsService {
    /** HTTP client for API calls. */
    private readonly _http = inject(HttpClient);

    /** Shared observable cache helper. */
    private readonly _sharedService = inject(SharedService);

    /** BFF endpoint for hosts. */
    private readonly _baseUrl: string = '/api/hosts';

    /** Cached GET observables keyed by method name and arguments. */
    private readonly _cache = new Map<string, Observable<HostCacheType>>();

    /**
     * Retrieves a page of hosts.
     *
     * @param params - Paging, sorting, search and filters.
     * @returns Observable of the hosts page with pagination meta.
     */
    public getAll(params?: HostQueryParams): Observable<ApiGetAllResponse<ApiHost>> {
        return this._sharedService.getCached(this._cache, `getAll-${JSON.stringify(params ?? {})}`, () =>
            this._http.get<ApiGetAllResponse<ApiHost>>(this._baseUrl, { params: buildQueryParams(params) }),
        );
    }

    /**
     * Retrieves a single host.
     *
     * @param id - Host id.
     * @returns Observable of the host record.
     */
    public getById(id: string): Observable<ApiHost> {
        return this._sharedService.getCached(this._cache, `getById-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiHost>>(`${this._baseUrl}/${id}`)
                .pipe(map((response) => response.data)),
        );
    }

    /**
     * Creates a host.
     *
     * @param data - New host details.
     * @returns Observable of the created host.
     */
    public create(data: CreateHostDto): Observable<ApiHost> {
        return this._http.post<ApiSingleResponse<ApiHost>>(this._baseUrl, data).pipe(
            map((response) => response.data),
            tap(() => this.clearCache()),
        );
    }

    /**
     * Deletes a host.
     *
     * @param id - Host id.
     * @returns Observable that completes once the host is deleted.
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`).pipe(tap(() => this.clearCache(id)));
    }

    /**
     * Clears cached reads.
     *
     * @param id - When given, clears that host's entries and every list query; otherwise clears everything.
     */
    public clearCache(id?: string): void {
        if (!id) {
            this._cache.clear();
            return;
        }
        for (const key of this._cache.keys())
            if (key.endsWith(`-${id}`) || key.startsWith('getAll-')) this._cache.delete(key);
    }
}
```

### 10.2 Rules

- **Providing the service:**
  - Use `@Injectable({ providedIn: 'root' })`.
  - Use `@Injectable()` only for wizard-scoped state services that a component lists in `providers`.
- **Private members** are `private readonly _camelCase`. This applies to injected dependencies, endpoints and caches.
- **Endpoints:**
  - Use BFF paths only: `'/api/<entity>'` in `_baseUrl`, with additional endpoints in `_<name>Url`.
  - **Never** reference the AWS backend URL in app code.
  - Do not scatter inline `'/api/…'` literals in methods. Build sub-paths from the fields: `` `${this._baseUrl}/${id}/stats` ``.
- **Typing:**
  - Always pass the response type to the HttpClient generic: `get<ApiGetAllResponse<ApiHost>>`.
  - Always declare an `Observable<T>` return type.
- **Response unwrapping:**
  - List calls return `ApiGetAllResponse<T>`, because callers need `meta.pagination`.
  - Single-entity calls unwrap with `map((response) => response.data)`.
- **Query params:**
  - Build them with `buildQueryParams(params)` only. Never build `HttpParams` by hand or concatenate `?filters=` into a URL.
  - Filters use the Hasura-style `QueryFilter`: `{ statusId: { _eq: 1 } }`, `{ name: { _ilike: '%abc%' } }`, `{ _or: [ … ] }`. The operators are `_eq`, `_ne`, `_gt`, `_gte`, `_lt`, `_lte`, `_in`, `_nin`, `_like`, `_ilike`, `_or` and `_and`.
- **Caching:**
  - Wrap reads that several screens reuse in `this._sharedService.getCached(this._cache, key, factory)`.
  - Use key formats from §3.8.
  - Add the service's `<Entity>CacheType` to `DashboardCacheType`.
  - Every mutation ends with `tap(() => this.clearCache(id?))`.
- **Method names:**
  - `getAll`, `getById`, `create`, `update`, `delete`, `bulkDelete`.
  - `get<SubResource>` for sub-resources (`getStatsById`).
  - `get<X>Stream` for reactive pages.
  - The class name already carries the entity, so new services do not repeat it (`getById`, not `getHostById`).
- **Mapping:** pure functions turn `Api*` records into `Ui*` view models, for example `mapHostToUi(api: ApiHost): UiHost`. These live in the feature's `utils/` or as a private method of the service that returns UI data.
- **Errors:**
  - Mutations **propagate** errors to the caller.
  - Read streams that feed a page, such as `get<X>Stream`, may recover with `catchError` → `Logger.error` → `of(emptyShape)` so the page stream survives.
- Use `withCredentials: true` only for `/api/auth/*` calls.

### 10.3 Consuming a service in a component

**One-shot loads** use this standard pipe. Operator order matters: loading state first, error recovery next, teardown last.

```ts
this.hostsService
    .getAll(params)
    .pipe(
        withLoading(this.isLoading),
        catchError((error: unknown) => {
            Logger.error('HostsComponent', 'Error fetching hosts:', error);
            return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
    )
    .subscribe((response) => this.hosts.set(response.data.map(mapHostToUi)));
```

- Use `.subscribe((value) => …)` for a single `next` handler.
- Use `.subscribe({ next, error })` when you also need `error` or `complete`.
- Never pass positional callbacks (`subscribe(next, error)`), which are deprecated.
- `takeUntilDestroyed(this.destroyRef)` is **always the last operator**. Do not use `takeUntil(this.destroy$)` or manual `.unsubscribe()`.

**Reactive pages**, where search, filters, sort and pagination combine, use a `get<X>Stream(config)` method on the service. The component feeds it signals through `toObservable()` and subscribes once in the constructor:

```ts
// Component
const searchTerm$ = toObservable(this.searchTerm);
const refreshTrigger$ = toObservable(this.refreshTrigger);
const filters$ = toObservable(computed<QueryFilter>(() => this.prepareFilters()));

this.licensesService
    .getLicensesStream({ searchTerm$, refreshTrigger$, filters$ })
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
        next: (response) => {
            this.licenseData.set(response.data);
            this.totalCount.set(response.total);
        },
        error: (error: unknown) => Logger.error('LicensesComponent', 'Fatal error in licenses stream:', error),
    });
```

```ts
// Service: combineLatest → delay(0) → switchMap → inner catchError → map to PaginatedResponse<UiX>
return combineLatest([debouncedSearch$, config.refreshTrigger$, config.filters$]).pipe(
    // Defer emissions to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError (NG0100)
    delay(0),
    switchMap(([search, , filters]) =>
        this.getAll({ search: search || undefined, filters }).pipe(
            catchError((error: unknown) => {
                Logger.error('LicensesService', 'Error fetching licenses:', error);
                return of(EMPTY_LICENSES_RESPONSE);
            }),
        ),
    ),
    map((response) => ({ data: response.data.map(mapLicenseToUi), total: response.meta.pagination.totalCount, … })),
);
```

- **Debounced search box:** use `searchHandler(signal, factory, destroyRef, callbacks)` from `@shared/utils`.
- **Fetch every page** (exports, pickers): use `fetchAllBatch(fetcher, params, options)`. Do not write manual page loops.
- **Minimum spinner duration** (saving modals): use `withMinimumDuration(ms)`.

---

## 11. State, signals and RxJS

- **Signals hold state. RxJS is for HTTP, time-based streams and event streams.** There is no NgRx, and `BehaviorSubject` is not used for state.
- **Shared state lives in an injectable service or store** with private writable signals and read-only public views:
  ```ts
  @Injectable({ providedIn: 'root' })
  export class ImpersonationStore {
      /** Active impersonation session, or null when acting as yourself. */
      private readonly _session = signal<ImpersonationSession | null>(null);

      /** Read-only view of the active session. */
      public readonly session = this._session.asReadonly();

      /** Whether an impersonation session is active. */
      public readonly isImpersonating = computed<boolean>(() => this._session() !== null);
  }
  ```
  **Never** expose a writable signal publicly. **Legacy:** `ChannelsListStateService` and `CreateHostStateService.hostDetails` do this.
- **Subjects** are only for event streams that need RxJS operators.
  - Name them with a `$` suffix.
  - Keep them private and expose them as observables:
    ```ts
    private readonly _pendingConversions$ = new Subject<string[]>();
    public readonly pendingConversions$ = this._pendingConversions$.asObservable();
    ```
- **Layout state:**
  - `MainLayoutStore`, a static class, holds the breadcrumb.
  - `SubNavbarService` holds the projected template.
  - `LayoutService` holds the page overflow setting.
- **Interop:**
  - Use `toObservable()` to feed signals into debounced or combined streams.
  - Use `toSignal()` for route params and socket streams.
  - `rxResource` is accepted for one-request-per-input loading.
- **Browser storage:** see §14.2.

---

## 12. Error handling and logging

- **Every `catchError` types its parameter as `unknown`.** Narrow it before reading fields:
  ```ts
  catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 404) return of(null);
      Logger.error('LicensesService', 'Error fetching player info:', error);
      return EMPTY;
  }),
  ```
- **Never fail silently.** Every `catchError` and every subscribe `error` handler logs through `Logger`.
- **Recovery value:**
  - Return `EMPTY` when there is nothing to render.
  - Return `of(emptyShape)` inside a `switchMap` that must keep the outer stream alive.
  - Use `throwError` only to rethrow on purpose.
- **Logger**, from `@shared/utils`: `Logger.error | warn | info | log(context, message, ...args)`.
  - `context` is the **exact class name**.
  - `message` ends with a colon when an error object follows.
  - **`console.*` is not allowed in app code.**
- **Do not use `try/catch` around HTTP.** Handle errors in the pipe.
- **Do not handle 401 per call.** `authInterceptor` handles expired sessions globally.
- **User feedback:**
  - `ToastService` (`success`, `error`, `info`, `warning`) for transient results.
  - `<app-confirmation-modal type="error">` for blocking errors.
  - A page-level error state for a resource that failed to load, using `ntv-error-states`. Map status codes to 403, 404 and 500 variants the way `toSingleHostErrorVariant()` does.
- **Never show raw backend error text or stack traces** to users.

---

## 13. Routing, guards and interceptors

- **All routes are in `app.routes.ts`.** A feature follows this shape:
  ```ts
  {
      path: 'hosts',
      children: [
          { path: '', component: HostsComponent },
          { path: 'create', component: CreateHostComponent },
          { path: ':id', component: SingleHostComponent },
      ],
  },
  ```
  - Paths are kebab-case and plural.
  - The route param is `:id`.
  - Create flows use `create`.
  - The authenticated shell is `MainLayoutComponent` with `canMatch: [authGuard]`.
- **Guards** are functional `CanMatchFn`s used through `canMatch`. Files are named `<name>.guard.ts` and exports `<name>Guard`.
  - Do not declare guards inline in `app.routes.ts`.
  - Reuse `roleGuard` and `superAdminOnlyGuard`.
  - Guards return `false` on the server. The browser pass re-runs them.
- **Route params:**
  - Use `ActivatedRoute`: `this.route.snapshot.paramMap.get('id')`, or `paramMap` when the component can be reused across ids.
  - Read query params with brackets: `queryParams['returnUrl']`.
- **Interceptors** are functional `HttpInterceptorFn`s, registered in `app.config.ts` through `withInterceptors([...])`. Do not register class interceptors.
- **Unknown routes** fall through to `CheckSessionComponent` (`'**'`).
- **New projects:** prefer lazy `loadComponent` for routes. This repo currently loads every route eagerly through the `@features` barrel (Appendix A).

---

## 14. SSR and browser APIs

Every route is server-rendered (`RenderMode.Server`). Code runs on Node first, so:

### 14.1 Browser-only APIs

- Guard `window`, `document`, `localStorage`, `sessionStorage`, `navigator`, `matchMedia` and third-party DOM libraries:
  ```ts
  private readonly isBrowser: boolean = isPlatformBrowser(inject(PLATFORM_ID));
  …
  if (!this.isBrowser) return;
  ```
- **DOM measurement and library setup** (Leaflet, Google Maps, ApexCharts, scroll restoration) go in `afterNextRender()`.
- Prefer `inject(DOCUMENT)` over the global `document`.
- Auth0 providers are browser-only (`browserOnlyProviders`, merged in `main.ts`), and the auth interceptor skips the server.

### 14.2 Browser storage

- Access it only behind `isBrowser`.
- Name keys `ntv_<snake_case>` through a `*_STORAGE_KEY` constant.
- **Never store tokens or personal data** (emails, phone numbers) in `localStorage`. The session lives in the HttpOnly `__Secure-session_id` cookie.

### 14.3 Runtime configuration

- The browser gets keys and URLs from **`EnvironmentService`**. The value is loaded from the BFF's `GET /api/config` during SSR, passed to the browser through `TransferState`, and initialised by `provideEnvironmentInitializer()`.
  ```ts
  private envService = inject(EnvironmentService);
  const apiKey = this.envService.config.googleMapsApiKey;
  ```
- **To add a value:**
  1. Add it to `.env.example`.
  2. Read it in `src/server/config/environment.config.ts`.
  3. Return it from `/api/config`.
  4. Add it to the config type.
- **Never** hard-code keys, client ids or URLs in `src/app`.

---

## 15. Forms

| Situation                                                                 | Use                                                                                                  |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| New multi-field form backed by a state signal (wizards, edit modals)      | **Signal Forms** (`@angular/forms/signals`). Put the schema in `<name>.schema.ts` and bind fields with `[formField]`. |
| Existing forms, or config-driven forms built from field constants          | **Typed Reactive Forms**: `new FormControl<string>('', { nonNullable: true })`, or `formBuilder(fb, FIELDS)` from `@shared/utils` |
| One input bound to a signal (search, rename)                              | `[ngModel]="name()"` with `(ngModelChange)="name.set($event)"`. Do not use `[(ngModel)]` on signals. |

```ts
/** Validation rules for the screen details form. */
export const screenFormSchema = schema<ScreenDetails>((path) => {
    required(path.screenName, { message: 'Screen name is required' });
    maxLength(path.screenName, MAX_TEXT_LENGTH, { message: `Use ${MAX_TEXT_LENGTH} characters or fewer` });
});
```

- **Validators:**
  - Sync validators are factory functions named `<name>Validator(): ValidatorFn`.
  - Async validators are named `create<Name>AsyncValidator(...)`.
  - Error keys are camelCase booleans (`{ invalidChars: true }`).
  - New validators go in `shared/validators/`.
- **Validation messages** are `_MESSAGE` constants or schema messages, not literals scattered through templates.
- **Validate on the client, and also trust the server.** Disable submit while the form is invalid or a request is running.

---

## 16. BFF server (`src/server`)

The BFF is an Express 5 server. It serves SSR and proxies `/api/*` to the backend.

| Folder / file                              | Holds                                                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `src/server.ts`                            | App wiring, in order: helmet → Permissions-Policy → compression → body parsers → static → `/health` → auth/config/AI endpoints → `/api` proxy → SSR |
| `server/config/environment.config.ts`      | **The only place that reads `process.env`.** Exposes `as const` SCREAMING_SNAKE config objects (`API_CONFIG`, `SERVER_CONFIG`). |
| `server/middleware/<name>.middleware.ts`   | Exported arrow functions typed `(req: Request, res: Response, next: NextFunction): void`                  |
| `server/services/<name>.service.ts`        | Classes plus an exported singleton (`export const httpClient = new HttpClientService();`)                 |
| `server/utils/<name>.util.ts`              | `export function` helpers                                                                                 |
| `server/types/<name>.types.ts`             | Request and response types                                                                                |

Rules that differ from the app:

- **`async`/`await` with `try/catch` is the norm** on the server.
- Relative ESM imports end in **`.js`**: `import { httpClient } from './server/services/http-client.service.js';`.
- Read env vars **only** through `environment.config.ts` with bracket access (`process.env['AWS_API_URL']`). Mark required ones with `requireEnv()`. Every new variable goes into `.env.example`.
- **Error responses** have the shape `{ error: 'snake_case_code', errorDescription: 'Human readable sentence' }`. Pass upstream status codes through, and return 502 when the upstream gives none.
- **The proxy forwards only the `Cookie` header** (`buildForwardHeaders`). Never forward `Authorization` or arbitrary client headers. It strips `Domain=` from upstream `Set-Cookie` headers.
- **Endpoints that hide third-party keys** (`/api/ai/*`) are registered **above** the `/api` catch-all.
- **Logging** uses `console.*` with a `[Tag]` prefix, with verbose logs gated behind `ENABLE_LOGGING`. Never log cookies, tokens or auth response bodies.
- Do not change security headers (helmet: CSP, HSTS, frameguard and so on) without running `npm run test:headers`.
- `any` is not allowed here either.

---

## 17. Testing

- **Stack:** Jasmine and Karma. Specs sit next to the file they test (`x.component.spec.ts`).
- **Zoneless setup.** Every component spec provides zoneless change detection and sets required inputs **before** the first change detection:
  ```ts
  beforeEach(async () => {
      await TestBed.configureTestingModule({
          imports: [ConfirmationModalComponent],
          providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()],
      }).compileComponents();

      fixture = TestBed.createComponent(ConfirmationModalComponent);
      fixture.componentRef.setInput('isVisible', true);
      await fixture.whenStable();
  });
  ```
- **Service tests** use `HttpTestingController`, and verify there are no outstanding requests after each test:
  ```ts
  afterEach(() => httpMock.verify());

  it('replays the cached record instead of refetching', () => {
      read();
      httpMock.expectOne(url).flush(response);
      expect(read()).toEqual(response);
      httpMock.expectNone(url);
  });
  ```
- **Do not use `fakeAsync`**, because the app is zoneless. Use real timers with `async`/`await`; `with-minimum-duration.util.spec.ts` shows how.
- **Test names** state behaviour as a sentence: `'replays the cached record instead of refetching'`.
- **Minimum coverage for new code:**
  - Every public method of a new service.
  - Every exported util.
  - The inputs and outputs of new shared components.
- A spec containing only `should create` is not a test. Write real tests or delete the generated stub.
- Use the `MOCK_` prefix for fixtures, declared in the spec or in a co-located `*.mock.ts`.

---

## 18. Git workflow

### 18.1 Branches

- Branch from `development`, and open PRs into `development`. `main` and `production` are release branches.
- Name branches `<type>/<ticket>-<short-kebab-description>`, with the ticket in lowercase:
  ```
  feature/ntv-505-edit-host-modal
  fix/ntv-470-host-breadcrumb
  chore/ntv-482-sprite-icons
  ```
  The types are `feature/`, `fix/` and `chore/`. **Legacy:** `feat/`, `bugfix/`, `feat-466/…`, uppercase `UIV2-`.
- Release candidates are named `feature/rc-v<major>.<minor>.<patch>`.

### 18.2 Commits (enforced by commitlint)

```
<type>(<scope>): <Subject in sentence case>
```

- **Types** are `feat`, `feature`, `fix` and `chore`. Commitlint **rejects** anything else, including `refactor`, `revert`, `WIP` and `docs`. Use `chore:` for refactors and housekeeping. For reverts, keep git's own `Revert "…"` message.
- **Scope** is optional. It is the ticket in lowercase (`ntv-505`) or the feature (`playlists`).
- **Subject:**
  - Sentence case, imperative mood, no trailing period.
  - Say what changed for the user or the code: `feat(ntv-505): Show 404, 403 and 500 error states on the single host page`.
- Make one logical change per commit. Do not push `WIP:` commits to shared branches.
- **Do not bypass the hooks** (`--no-verify`). The pre-commit hook formats staged files, and the commit-msg hook validates the message.
- The `.warp` smart-commit workflow generates types that commitlint rejects. Do not use it until it is fixed.

### 18.3 Pull requests

- Give the PR a short description of what changed and how to verify it. Add screenshots for UI changes, in light and dark mode.
- `npm run build` must pass locally. CI runs only `npm audit` (and Snyk), so the build is your responsibility.
- Respond to review comments in follow-up commits (`chore: Address PR review comments`), and do not force-push over a review.

---

## 19. Reuse before you add

Check these before you write something new.

### 19.1 Shared components (`@shared/components`)

| Need                                   | Use                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Confirm, warning, delete or success dialog | `app-confirmation-modal`: `type`, `requiredText` for type-to-confirm, `isLoading` |
| "Leave without saving?" dialog         | `app-unsaved-modal`                                                                   |
| Blocking progress                      | `app-saving-modal`, combined with `withMinimumDuration`                               |
| Data table                             | `app-table`, or `app-table-panel` for a toolbar plus table; custom cells via `ng-template ntvTableCell` |
| Table toolbar (search, chips, bulk delete, export) | `app-table-toolbar`                                                       |
| "Showing X of Y" with Show more        | `app-pagination-info`                                                                 |
| KPI card                               | `app-stats-card`, with `[isLoading]` for the skeleton                                 |
| Debounced search input                 | `app-searchbar`                                                                       |
| Filter popover (checkbox, radio, tree) | `app-filter-dropdown`                                                                 |
| Autocomplete                           | `app-async-autocomplete` (server-paged, CVA) or `app-dealer-dropdown`                 |
| Button with a sprite icon              | `app-button`                                                                          |
| Tabs                                   | `app-tabs`                                                                            |
| Collapsible section                    | `app-accordion`                                                                       |
| File upload (Filestack)                | `app-uploader`, `app-upload-toast`                                                    |
| Toast notifications                    | `ToastService` with `app-toast`, which is mounted in the app root                     |
| Empty state                            | `app-empty`                                                                           |
| Thumbnail skeleton grid                | `app-thumbnail-skeleton`                                                              |
| Map / territory drawing                | `app-territory-map`, `app-google-maps`                                                |

### 19.2 Utils (`@shared/utils`)

| Need                                   | Use                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Loading flag around a request          | `withLoading(signal)`                                                                 |
| Keep a spinner up for at least N ms    | `withMinimumDuration(ms)`                                                             |
| Query string                           | `buildQueryParams(params)`                                                            |
| Fetch all pages                        | `fetchAllBatch(fetcher, params, { concurrency, maxRecords })`                         |
| Debounced server search from a signal  | `searchHandler(signal, factory, destroyRef, callbacks)`                               |
| Logging                                | `Logger`                                                                              |
| Dates                                  | `toValidDate`, `formatDateOnly`, `formatDateMedium`, `formatDateTime`, `formatTimezoneLabel`, `getWeekRange`, … (`format-date.util.ts`, `date-range.util.ts`) |
| Stats card data                        | `createStatItem`, `createTrendStat`, `computeTrend`                                   |
| Business hours                         | `parseBusinessHours`, `formatTodayBusinessHours`                                      |
| Files and media                        | `getFileExtension`, `validateFilename`, `getMediaType`, `downloadMedia`, `sniffImageFormat` |
| Names and slugs                        | `toSlug`, `resolveNextCopyName`, `nameCharValidator`, `duplicateNameValidator`        |
| Clipboard                              | `copyToClipboard`, or the `[appCopy]` / `[appCopyIcon]` directives                    |
| Skeleton loops                         | `getSkeletonArray(n)`                                                                 |
| Table toolbar buttons and export rows  | `getStandardToolbarButtons`, `getExportData`                                          |

### 19.3 Constants and types

- `SVG_ICONS` maps sprite keys.
- `COLORS` and `STAT_COLOR_CLASS` hold colors.
- `SEARCH_MIN_LENGTH` is the minimum search length.
- `BaseQueryParams`, `QueryFilter` and `FilterOperator` describe query parameters.
- `TableColumn`, `TableToolbarButton` and `StatsData` describe table and stats UI.
- `ApiGetAllResponse<T>`, `ApiSingleResponse<T>` and `PaginatedResponse<T>` are the response envelopes.

---

## 20. PR checklist

- [ ] Files are in the right folder and named per §2 and §3. Class names match file names.
- [ ] No `changeDetection`, no `standalone: true`, no decorators for inputs, outputs or queries, and no constructor DI.
- [ ] Every signal, computed, input, output and model has a generic. Constants and literal fields are annotated. Every method has a return type. No `any`.
- [ ] Explicit access modifiers: `public` for the API, `protected` for template-only members, `private` for internals. `_` only in services and stores.
- [ ] JSDoc on every member, in the §6 format: no `{Type}`, no `@public`/`@description`, no `@returns` for `void`.
- [ ] Import group headers are present and spelled exactly. Aliases are used, with no `../` crossing module boundaries. No default exports.
- [ ] HTTP calls use `withLoading` → `catchError((error: unknown) => …)` with `Logger.error` → `takeUntilDestroyed(this.destroyRef)`. No `console.*`.
- [ ] Single-statement `if`s have no braces. `??` for fallbacks. `'—'` for empty cells.
- [ ] Templates use control flow with `track`, call signals with `()`, and put `data-testid` last on new interactive elements.
- [ ] SCSS: one BEM root block, `@apply`, tokens instead of hex, a `:host-context(.dark)` block, and a comment on every `::ng-deep`.
- [ ] Browser APIs are guarded for SSR. No secrets or PII in app code or storage.
- [ ] `npm run build` passes. Specs are added or updated.
- [ ] Commits pass commitlint, and the branch is named `<type>/<ticket>-<desc>`.

---

## Appendix A: Where ncompasstv-dashboard deviates today

Measured 2026-10-07. Fix these opportunistically, or as dedicated `chore:` PRs.

| Area                              | Standard                              | Current state                                                                                                   |
| --------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Change detection                  | Omit (OnPush default)                 | 106 of 178 components set `ChangeDetectionStrategy.Eager` (from the v22 migration, `fe5dd44b`); 14 set OnPush explicitly |
| `standalone: true`                | Omit                                  | Present in 77 components                                                                                        |
| `any`                             | None                                  | 190 in 57 files. Hotspots: `table.component.ts` (27), `autocomplete.component.ts` (16), `playlist-grid.component.ts` (13) |
| `console.*`                       | `Logger` only                         | About 42 calls in `src/app` (`dealers.component.ts` has 6, `screens.component.ts` has 4)                        |
| Hard-coded hex in SCSS            | Tokens                                | 856 in 94 files; `#091635` (`primary-main`) alone appears 96 times                                              |
| `::ng-deep`                       | Scoped and commented                  | 475 uses in 99 files; 39% have a comment                                                                        |
| Cross-module relative imports     | Aliases                               | 86 imports that go up 2 or more levels (20 go up 3 or more)                                                     |
| Layering                          | §2.3                                  | core → features: 17 imports; shared → features: 15; feature → feature: 30                                       |
| JSDoc variants                    | §6 format                             | 813 blocks in the `@public`/`@description` style and 230 with `@definition` (mostly channels, users, filestack) |
| Import headers                    | Every file                            | About 47% of files; casing is mixed (`Angular imports` 41 times, typo `Angualr` 3 times)                        |
| File suffixes                     | Singular                              | `.interfaces.ts` 33, `.constants.ts` 51, `.utils.ts` 14, `auth-guard.ts` / `guest-guard.ts`                     |
| Template-member visibility        | `protected`                           | Mixed: signals are 630 protected and 366 public                                                                 |
| Writable signals exposed publicly | `asReadonly()`                        | `ChannelsListStateService`, `CreateHostStateService.hostDetails`                                                |
| Tests                             | Real specs                            | 133 of 158 specs are only `should create`. `app.spec.ts` is stale. No CI job runs tests, the build or Prettier.  |
| Routing                           | Lazy for new projects                 | Every route is eager through the `@features` barrel. The `auth` route is declared twice. The inline `dealerRestrictionGuard` duplicates `roleGuard`. |
| Config                            | Values from the BFF                   | The Auth0 domain, clientId and audience are hard-coded in `app.config.ts` and `callback.component.ts`. `.env.example` lacks `OPENAI_API_KEY`, `SHOWCASE_URL`, `NG_ALLOWED_HOSTS` and `NG_TRUST_PROXY_HEADERS`. |
| PII in storage                    | None                                  | `ntv_user_traits` stores the user's email, contact number and role in `localStorage`                            |
| Dead or duplicate files           | None                                  | `features/licenses/services/licenses/` (a copy of the core service), `media-download.util.ts` (a duplicate), the five root-level files in `shared/components/territory-map/`, `hosts/index,.ts`, and unused components (`app-content-grid`, `app-data-page`, `app-showcase-preview`) |
| Typos                             | None                                  | `player.interfce.ts`, `reports.contants.ts`, `_baseUersEndpont`, `AcountStatus`, `CreateUserDTO`                 |
| Dependencies                      | Same Angular major                    | `@angular/cdk ^21`, `@angular/google-maps ^21` alongside core `^22`                                             |
| Tooling                           | Working scripts                       | `inject-testid.mjs` relies on an undeclared transitive `glob@7`. `.vscode/launch.json` points at `http://localhost:4200`. `.editorconfig` sets line length 120 while Prettier uses 100. |
| Older docs                        | This file                             | `.claude/CLAUDE.md` says there is an `@env` alias (there isn't), that Eager was stripped (it wasn't), and that `public` is the default visibility. `docs/CODING_STANDARDS.md` line 1 is corrupted (`the n# Coding Standards`). `angular-guidelines.md` and `repo_guides.md` contradict each other on `standalone`. |

---

## Appendix B: Decisions and rationale

Where the codebase was split, this is what the standard picked and why. Other repos should adopt the same choices.

| Topic                                  | What the code does                                           | Standard                                  | Why                                                                                     |
| -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `standalone: true`                     | Omitted in 101 files, explicit in 77                         | Omit                                      | It has been the default since v19. Same reasoning as `changeDetection`: don't restate defaults. |
| `changeDetection`                      | Eager 106, OnPush 14, unset 58                               | Omit, and never Eager                     | OnPush is the v22 default. The app is zoneless and signal-driven.                       |
| Visibility of template-only members    | Signals: protected 630 / public 366. Methods: protected 741 / public 635 | `protected`                   | Newer code uses it. It keeps template-only members out of the class's public API, and Angular's style guide recommends it. |
| Variable typing                        | Recent cleanup commits add `: string`, `<boolean>`, `<number>` | Annotate everything except locals       | This is the team's explicit direction (commits `f5a6fa70`, `b37aff42`, `40b7c90d`, `058841f0`). |
| Single-statement `if`                  | 1,395 braceless vs about 660 legacy braced                   | No braces                                 | Several cleanup commits removed braces, and none added them back (`bb379654` "Coding standards removed curly braces", `08e18bd5`, `755a7636`). |
| JSDoc `{Type}` in tags                 | No types in about 90% of `@param`                            | No `{Type}`                               | TypeScript already declares types, and duplicates drift.                                |
| JSDoc `@returns` for void              | Written 740 times, omitted more often                        | Omit                                      | The signature already says `void`. Both written guides (`CODING_STANDARDS.md`, `repo_guides.md`) say to skip it. |
| JSDoc `@public` / `@description`       | 813 blocks (about 17%)                                       | Don't use                                 | These duplicate the TypeScript modifier and the summary line.                           |
| File suffix singular or plural         | `.interface` 93 vs 33; `.util` 59 vs 14; `.constant` 49 vs 51 | Singular                                 | Matches `.component`, `.service` and `.pipe`. One rule is easier than one per kind.     |
| Guard file name                        | `auth-guard.ts` (×2) vs `role.guard.ts`                      | `.guard.ts`                               | Consistent with the other kinds. Set `"type": "guard"` in `angular.json`.               |
| `Ui` vs `UI`                           | 33 vs 9                                                      | `Ui`                                      | It is the majority, and PascalCase treats acronyms as words.                            |
| `Dto` vs `Request` / `Payload`         | 35 vs 14 vs 5                                                | `Dto`                                     | It is the majority, and `core/dto/` already exists.                                     |
| Service CRUD names                     | Entity-specific names (`getHostById`) are the majority       | Generic names for new services (`getById`) | The class already names the entity, so call sites read `hostsService.getById(id)`. Existing names stay. |
| Load-method verb                       | `load` 96, `fetch` 13                                        | `load`                                    | It is the majority. `fetch` is easily confused with the global `fetch()`.               |
| Modal close output                     | `modalClose` 22 vs four other names                          | `modalClose`                              | It is the majority, and it matches `app-confirmation-modal`.                            |
| Branch prefix                          | `feature/` 94, `feat/` 19                                    | `feature/`                                | It is the majority. Commitlint accepts both `feat` and `feature` in commit types.       |
| Responsive approach                    | Leans mobile-first; `.agents/workflows/responsive.md` says desktop-first | Mobile-first                  | Tailwind's breakpoints are min-width, and `CLAUDE.md` and most of the code agree.       |
| Accessibility attributes               | Not added by default                                         | **Open: the team must decide**            | Not adding them was a deliberate choice for this repo. A company-wide standard should decide whether alt text and labels on icon-only buttons are required. |
| Lazy routes                            | All eager                                                    | **Open: recommended for new projects**    | Not yet adopted here. Converting would change the `@features` barrel import pattern.    |
