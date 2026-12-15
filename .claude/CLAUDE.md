# CLAUDE.md

This file documents the **actual** coding patterns observed in this codebase. It is not a list of best practices — it is what is true in the code today, so future Claude sessions can match the existing style without re-explaining.

---

## 1. Project shape

- **Stack**: Angular 22 (standalone components, signals, control-flow templates), TypeScript ~6.0. No SSR: client-rendered, UI-only app. There is no backend: `src/app/core/mocks/` holds a mock HTTP interceptor and fetch shim that answer every `/api/*` call (and the few third-party calls) from in-memory data. `npm start` runs `ng serve`.
- **UI kit**: `@ntv360/component-pantry` (third-party design system — `Button`, `Tabs`, `Popover`, `Dropdown`, `DateRangePicker`, etc.) wrapped/composed inside `src/app/shared/components/`.
- **Auth**: mock only. `AuthService` signs in a preset user (Super Admin, Admin, Dealer, Dealer Admin) picked on the login screen; there is no identity provider.
- **Styling**: TailwindCSS 3.4 + SCSS, `@apply` heavy.
- **State / async**: Signals first, RxJS only where streams are needed (`combineLatest`, `switchMap`, `debounceTime`).
- **Charts**: ApexCharts (`ng-apexcharts`). Maps: Leaflet + Google Maps.
- **Package manager**: npm. **Formatting**: Prettier (4-space tabs, 100 width, single quotes, trailing commas, `bracketSameLine: true`, `prettier-plugin-organize-imports`).
- **Change detection**: Zoneless (`provideZonelessChangeDetection()`). On Angular 22 the **default is `OnPush`** — do **not** set `changeDetection` at all on new components; omitting it gives OnPush. Never add `ChangeDetectionStrategy.Eager` (the v22→ upgrade migration injected it everywhere to keep old CheckAlways behavior; we stripped it on purpose). The 7 components that explicitly set `ChangeDetectionStrategy.OnPush` are redundant-but-harmless legacy. Since state is signals-first, OnPush is safe by default.
- **Folders**:
    ```
    src/app/
      core/        guards, services, dto, interfaces (app-wide infrastructure)
      features/    one folder per route domain (licenses, dealers, hosts, ...)
      shared/      reusable components, directives, pipes, utils, constants, validators
      layout/      main-layout, navbar, sub-navbar
    ```
- **Path aliases** (use these, never relative paths across modules):
    - `@core`, `@core/*`
    - `@features`, `@features/*`
    - `@shared`, `@shared/*`
    - `@layouts`, `@layouts/*`
    - `@env`
- **Scripts**: `npm start`, `npm run build`, `npm run pretty`, `npm test`, `npm run inject:testid` (auto-injects `data-testid` into HTML).

---

## 2. HTML / templates

- **Control flow**: `@if`, `@for (... ; track ...)`, `@switch`, `@defer (on timer(0)) { ... } @placeholder { ... }`. Never `*ngIf` / `*ngFor` — those are gone.
- **Track strategy**: `track $index`, `track item.label`, or composite keys like `track card.title + $index`.
- **Self-closing tags** for components without content: `<app-stats-card [statsData]="card" width="100%" />`. Wrapping tags otherwise.
- **`data-testid` everywhere** — every meaningful container has one. There is a script (`scripts/inject-testid.mjs`) that auto-injects these; run `npm run inject:testid` after adding markup. The IDs are kebab-case, often mirroring the BEM block: `data-testid="single-license-upper-left"`.
- **Signals are invoked**: `@for (item of licenseData(); track $index)` — note the `()`. Forgetting the parens is a real bug under OnPush components in this codebase.
- **Indentation**: 4 spaces. `bracketSameLine: true` so the closing `>` sits on the last attribute line.
- **SVG icons**: shared sprite at `assets/icons/icons-sprite.svg`, referenced via `<use [attr.href]="spritePath + '#' + icons['licenses']" />`. `SVG_ICONS` is a string-keyed lookup constant.
- **Buttons / inputs**: from `@ntv360/component-pantry` — `<ntv-button>`, `<ntv-dropdown>`, `<ntv-popover>`, `<ntv-tabs>`. Domain wrappers use the `app-` prefix (`<app-stats-card>`, `<app-table>`, `<app-confirmation-modal>`).
- **No accessibility attributes** are added by default (no `aria-*` on most elements). Don't add unless the user asks.
- **No comments**: no `<!-- … -->` comments in templates. Remove any existing ones in files you edit.
- **Loop repeated markup**: repeated sibling blocks become a typed constant array (or `computed()`) rendered with one `@for`.

---

## 3. CSS / SCSS

- **Tailwind via `@apply` inside SCSS**, not utility classes scattered through HTML (HTML does still mix in some Tailwind, but the dominant pattern is `@apply` inside a BEM selector):
    ```scss
    .licenses {
        @apply max-w-full overflow-hidden;
        &__stats {
            @apply grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3;
        }
        &__content {
            @apply mt-5 w-full;
        }
    }
    ```
- **BEM**: `.block`, `.block__element`, `.block--modifier`. Nested under one root selector with `&__`.
- **Responsive**: mobile-first (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`), Tailwind default breakpoints.
- **Units**: `rem` via Tailwind scale (`gap-5`, `text-sm`). Arbitrary values are bracketed `gap-[10px]`, `text-[13px]`.
- **No hardcoded colors**: no hex, `rgb()/rgba()` literals, or arbitrary colors (`text-[#8DCB2C]`). Use tokens from `tailwind.config.js`; if one is missing, add it there first.
- **No comments** in SCSS files. Remove any existing ones in files you edit.
- **`:host ::ng-deep`** is used freely to override pantry components — no apologies, no `:not()` scoping.
- **Tailwind tokens**: `text-primary-main`, `text-accent-main`, `bg-red-400`, `text-slate-400`. Custom tokens come from `tailwind.config`.
- **Animations**: handcrafted with grid-template-rows tricks (`grid-template-rows: 0fr → 1fr`) and `transition-[grid-template-rows]`.

---

## 4. TypeScript

- **Function style**: methods are method-shorthand on classes; standalone functions are `export function name(...)` (`formatDateOnly`, `withLoading`, `fetchAllBatch`). Arrow functions are reserved for callbacks and inline lambdas.
- **Async**: RxJS Observables, never `async`/`await` on HTTP. `.subscribe({ next, error })` form. `takeUntilDestroyed(this.destroyRef)` is the universal teardown.
- **Imports**: grouped by comment headers, ordered Angular → Third Party → `@core`/`@shared`/`@layouts` → relative:
    ```ts
    /** Angular Imports */
    import { Component, inject, signal } from '@angular/core';

    /** Third Party Imports */
    import { Button, Popover } from '@ntv360/component-pantry';

    /** Core Imports */
    import { LicensesService } from '@core/services/licenses/licenses.service';

    /** Local Imports */
    import { DetailsConceptComponent } from './tabs/details-concept/details-concept.component';
    ```
    `prettier-plugin-organize-imports` does the dedup/sort, but the section comments are added by hand and preserved.
- **Exports**: named only. Default exports are not used.
- **Type density**: explicit return types on all public methods (`: void`, `: Observable<X>`). Generics on signals: `signal<UILicense[]>([])`, `signal<Record<string, boolean>>({})`. `unknown` used in `catchError((err: unknown) => ...)`.
- **Null/undefined**: optional chaining + nullish coalescing (`license.alias ?? '—'`, `value || '—'`). Em dash `'—'` is the project's empty-cell placeholder; `'--'` also appears (legacy). Prefer `'—'` for new code.
- **Naming**:
    - Files: kebab-case. Components `*.component.{ts,html,scss,spec.ts}`. Services `*.service.ts`. Utils `*.util.ts`. Constants `*.constants.ts` or `*.constant.ts` (mixed; either is fine). Interfaces `*.interface.ts` or `*.interfaces.ts`. DTOs `*.dto.ts`. Guards `*-guard.ts`.
    - Classes: PascalCase. Component classes end in `Component`, services in `Service`.
    - Variables/methods: camelCase.
    - Constants: SCREAMING_SNAKE_CASE (`LICENSE_COLUMNS`, `FILTER_BY_TREE`, `SVG_ICONS`).
    - Interfaces: `ApiX` (raw API shape), `UIX` / `UiX` (mapped shape used by templates), `XQueryParams`, `XDto` / `CreateXDto` / `UpdateXDto`, `XCacheType`. Capitalization of `Dto` is mostly `Dto`, occasionally `DTO` — both exist; prefer `Dto`.
- **JSDoc** is dense — almost every field, computed, and method has one. See §7.
- **Strictness**: `tsconfig.json` has `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `strictTemplates`. Index-signature props must be accessed with brackets: `map['assigned']`, not `map.assigned`.

---

## 5. Components

- **Decorator skeleton** (copy this for new components):
    ```ts
    @Component({
        selector: 'app-foo',
        standalone: true,
        imports: [/* explicit, alphabetized roughly */],
        templateUrl: './foo.component.html',
        styleUrl: './foo.component.scss',
    })
    ```
    `standalone: true` always. Omit `changeDetection` — Angular 22 defaults to `OnPush`. Never set `ChangeDetectionStrategy.Eager`.
- **DI style — split convention**:
    - **Services** (`core/services/**/*.service.ts`): `private readonly _http = inject(HttpClient);` — underscore prefix + `readonly`.
    - **Components / directives**: `private licensesService = inject(LicensesService);` — no underscore, no `readonly`.
    - Match the file you're in. Don't migrate one to the other unless the user asks.
- **Visibility**:
    - `private` — internal services, helper methods, internal signals not bound to template.
    - `public` — fields/methods bound to the template (most signals, computed, event handlers). This is the dominant choice in feature components.
    - `protected` — also accepted for template-bound members; appears in `auth/login`, parts of shared components. Both work because templates are treated as subclass scope. When in doubt, use `public` (it's what the licenses/dealers/hosts components do).
- **Signals over fields**: state is always `signal()` / `computed()`. Plain mutable fields (`isLoadMore = false`) only for non-rendered scratch state.
- **Lifecycle**: `OnInit` for fetches, `AfterViewInit` for view-projection (`subNavbarService.setContent(...)`), `OnDestroy` for cleanup (`clearContent()`, `clearBreadcrumb()`). `constructor` is used for synchronous setup that doesn't depend on inputs (e.g. `initLicensesStream()`).
- **Subscriptions**: always `.pipe(takeUntilDestroyed(this.destroyRef))`. Inject `private destroyRef = inject(DestroyRef);` to use it.
- **File colocation**: each feature page = `*.component.{ts,html,scss,spec.ts}`. Sub-views go in `tabs/<tab-name>/` or `components/<sub>/`. Each feature has its own `interfaces/`, `constants/`, `components/`. Local barrel `index.ts` re-exports sub-components.
- **Component size**: medium-to-large is acceptable. The `LicensesComponent` is ~1000 lines. Don't split aggressively just because a file is long — match the surrounding density.
- **Templates use signal calls**: `licenseData()`, `selectedRows()`, `isLoading()`. Always remember the parens.

---

## 6. Services and API calls

- **HTTP layer**: `HttpClient` only. No `axios` for app code (axios is in deps but not imported in `src/app`).
- **Base URLs**: relative `/api/*` paths only — `private readonly _baseUrl = '/api/licenses';`. New endpoints need a route in the matching `src/app/core/mocks/*.mock.ts` file and must be registered in `mock-routes.ts`, otherwise the interceptor returns an empty list.
- **Response wrappers**:
    - List: `ApiGetAllResponse<T>` → `{ data: T[]; meta: { pagination: { totalCount, page, limit, totalPages, hasNextPage, hasPreviousPage } } }`.
    - Single: `ApiSingleResponse<T>` → `{ data: T }`. Always unwrap with `.pipe(map(res => res.data))`.
- **Standard service shape**:
    ```ts
    @Injectable({ providedIn: 'root' })
    export class XService {
        private readonly _http = inject(HttpClient);
        private readonly _sharedService = inject(SharedService);
        private readonly _baseUrl = '/api/x';
        private readonly _cache = new Map<string, Observable<XCacheType>>();

        public getAll(params?: XQueryParams) {
            /* buildQueryParams + cache */
        }
        public getById(id: string) {
            /* cache key `x-${id}` */
        }
        public create(data: CreateXDto) {
            /* tap(() => clearCache()) */
        }
        public update(id: string, data: UpdateXDto) {
            /* tap(() => clearCache(id)) */
        }
        public delete(id: string) {
            /* tap(() => clearCache(id)) */
        }
        public bulkDelete(ids: string[]) {
            /* tap(() => clearCache()) */
        }
        public clearCache(id?: string): void {
            /* selective by `-${id}` suffix */
        }
    }
    ```
- **Caching**: every GET is wrapped in `this._sharedService.getCached(this._cache, key, () => this._http.get(...))`. Cache keys are conventionally `getAll-${JSON.stringify(params)}`, `<entity>-${id}`, `<endpoint>-${id}`. Mutations call `clearCache(id?)` via `.pipe(tap(...))`.
- **Query params**: built with `buildQueryParams(params)` from `@shared/utils`. Never construct `HttpParams` inline.
- **Reactive streams**: complex pages expose a `getXStream(config: { searchTerm$, refreshTrigger$, filters$, ... })` method that returns `Observable<PaginatedResponse<UIX>>`. Inside: `combineLatest`, `delay(0)` (avoids NG0100), `switchMap`, `catchError(() => of(emptyShape))`. Components consume with `toObservable(signal)` for inputs.
- **Error handling**: `catchError(() => of(emptyShape) /* or EMPTY */)`. Return a fallback, set an error signal, or rethrow — never log.
- **No Logger**: don't use `Logger` or `console.*`. Remove existing calls and the import in files you edit.
- **Filter operators**: `_eq`, `_ne`, `_gt`, `_gte`, `_lt`, `_lte`, `_in`, `_nin`, `_like`, `_ilike`, `_or`, `_and` — see `filter-operator.interface.ts`. Used as `filters['statusId'] = { _eq: 1 }`.

---

## 7. JSDoc style

Short and precise, in `.ts` files only (none in `.scss` / `.html`).

- **Every member** of a service or feature component gets a comment. Fields, signals, computed, constants and interfaces use one line: `/** Description. */`.
- **Methods**: one sentence, then `@param name - Description.` per parameter, then `@returns Description.` only when not void. No-param void methods use one line.
- **No other tags**: no `@description`, `@public`, `@private`, `@returns void`, `@remarks`, `@example`, `@throws`, `@deprecated`.
- Format example:
    ```ts
    /**
     * Handles the timezone selection change.
     *
     * @param event - The selected option, or null if cleared.
     */
    public onTimezoneChange(event: DropdownOption | null): void { ... }
    ```

---

## 8. Signature patterns to repeat

These show up across multiple files — they are the project's "muscle memory." Use them by default.

1. **Reactive page pattern**: signals for inputs (`searchTerm`, `selectedDateRange`, `filterCheckedMap`, `refreshTrigger`) → `toObservable(...)` → service `getXStream({...})` → single subscription in `constructor` → `takeUntilDestroyed(this.destroyRef)`.
2. **Confirmation modals**: every destructive flow uses `<app-confirmation-modal>` with `[isVisible]`, `[type]="'warning' | 'success' | 'error' | 'delete'"`, `[title]`, `[message]`, `[confirmText]`, `[cancelText]`, `[showCancelButton]`, `(confirm)`, `(cancel)`, `(modalClose)`. Wrap in `@if (showXModal()) { ... }`.
3. **`withLoading(this.isLoading)` pipe**: toggles a `WritableSignal<boolean>` around an Observable. Drop it into any `.pipe(...)` chain that should show a spinner.
4. **`fetchAllBatch(fetcher, params, options)`**: paginated parallel fetch (default concurrency 3, max 10000 records). Use it instead of writing manual page loops.
5. **Stats card grid**: `@if (isStatsLoading()) { @for (s of [1,2,3]; track s) { <app-stats-card [isLoading]="true" /> } } @else { ... }` — skeleton loop with hardcoded `[1,2,3]` is the idiom.
6. **SubNavbar projection**: `<ng-template #subNavBarContent> ... </ng-template>` + `subNavbarService.setContent(this.subNavBarContent()!)` in `ngAfterViewInit` + `clearContent()` in `ngOnDestroy`.
7. **Breadcrumb on detail pages**: `MainLayoutStore.setBreadcrumb('Fetching...')` → set real value in `next`, fall back to id in `error`. Always `MainLayoutStore.clearBreadcrumb()` in `ngOnDestroy`.

---

## 9. Things deliberately NOT done

- **No `*ngIf` / `*ngFor`** — the project is fully on control-flow blocks.
- **No `BehaviorSubject` / `Subject` for state** — signals replaced them. RxJS is reserved for HTTP and time-based streams.
- **No constructor DI** (`constructor(private x: X)`) — always `inject()`.
- **No `HttpInterceptor` examples in app code** — interceptors come from DI providers; HTTP errors are caught per-call.
- **No `try/catch` around HTTP** — always `catchError` in the pipe.
- **No `async` pipe in templates** — components convert observables to signals or subscribe + `set()`.
- **No default exports.**
- **No PropTypes / runtime validation** at boundaries — TypeScript types are trusted.
- **No accessibility attributes by default** — `aria-*`, roles, alt text are sparse. Don't proactively add them; the user will ask if they want them.
- **No comments explaining what code does** — JSDoc captures intent, inline `//` comments are rare and reserved for non-obvious workarounds (e.g. `// Defer emissions to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError (NG0100)`).
- **No `console.*` and no `Logger`** — remove them when you see them.
- **No README or doc files** generated alongside features — feature folders contain code only. UI/UX documentation lives in `docs/ui-ux/` (see §12).

---

## 10. Quick reference: file you'll touch most

```
src/app/core/services/<entity>/<entity>.service.ts          # API + cache
src/app/core/services/<entity>/<entity>.interfaces.ts       # ApiX, XDto, XQueryParams
src/app/features/<entity>/<entity>.component.{ts,html,scss} # list page
src/app/features/<entity>/components/single-<entity>/...    # detail page (route :id)
src/app/features/<entity>/interfaces/                       # UIX, feature-only types
src/app/features/<entity>/constants/                        # columns, filter trees, dummy data
src/app/shared/utils/*.util.ts                              # cross-cutting helpers
src/app/shared/components/                                  # cross-feature UI
```

---

## 11. Unit testing

- **Runner**: Vitest via `@angular/build:unit-test` (ChromiumHeadless).
- **Targeted run** (use this, not the full suite): `npx ng test --watch=false --include=<path/to/x.spec.ts>`
- **Test dashboard**: ships with the uac-test plugin; `/uac-test:run` opens it at `http://127.0.0.1:5178/`. Runs stream in through `tools/test-dashboard/reporter.mjs`, registered in `angular.json` test options `reporters`. Don't pass `--reporters` on the command line.
- **Colocation**: `x.component.spec.ts` / `x.service.spec.ts` next to the source.
- **Component style**: standalone, zoneless (`provideZonelessChangeDetection()`), signal inputs via `fixture.componentRef.setInput`.
- **Selectors**: `[data-testid="..."]`.
- **Mocks**: `{ method: vi.fn().mockReturnValue(of(data)) } as unknown as Service` via TestBed `providers`. Never call a real API.
- **Names**: specs from Jira criteria are named `[<KEY> AC<n>] <behavior>`.
- **Don't test**: Angular itself, `@ntv360/component-pantry`, ApexCharts. Stub heavy child components.
- **Limits**: no real backend or cross-page routing; layout/colour checks are limited to class/token assertions. Mark other criteria "not unit-testable".
- **Baseline**: full suite not verified green (~53 known pre-existing failures). Run only the specs you wrote or changed.
- **Never weaken an assertion** to make a test pass. Report it.
- **Jira**: site `https://n-compass.atlassian.net`, keys like `NTV-123`. `/uac-test:run` posts ONE summary comment per run after approval.
- **Git**: never commit or push unless asked.

---

## 12. UI/UX work and handoffs

Applies whenever a change adds or alters a page, a menu, or the data a screen sends or receives. Start at `docs/ui-ux/README.md`; the `ui-handoff` skill (`.claude/skills/ui-handoff/SKILL.md`) has the full steps.

- **Same piece of work**: update the interfaces, the mock data, the page's file in `docs/ui-ux/handoffs/` and the status table in `docs/ui-ux/handoffs/README.md`. The work is not done until the handoff matches the code.
- **Types**: every request body and reply has a named interface. No `Observable<unknown>` and no inline body types in services; mock handlers use the same interfaces.
- **Proposed vs existing**: mark any endpoint the developers have not agreed as **Proposed**. Never present dummy data or a proposed contract as real.
- **Be honest**: list what differs from the design, what is dummy data, and what was not built or not tested.
- **Privacy**: made-up data only in docs and mocks. No real names, emails, keys, share links or local folder paths.
- **Design requests**: follow `docs/ui-ux/rebuild-guide.md`.
