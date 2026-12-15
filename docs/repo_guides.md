# 📘 NCompassTV Dashboard — Intern Developer Guide

Welcome to the **ncompasstv-dashboard** codebase! This guide covers everything you need to know to start contributing: project setup, architecture, coding patterns, styling, and workflows.

---

## Table of Contents

1. [Tech Stack Overview](#1-tech-stack-overview)
2. [Getting Started](#2-getting-started)
3. [Folder Architecture](#3-folder-architecture)
4. [Path Aliases](#4-path-aliases)
5. [Component Anatomy](#5-component-anatomy)
6. [Styling — Tailwind + SCSS + BEM](#6-styling--tailwind--scss--bem)
7. [Tailwind Configuration & Color Palette](#7-tailwind-configuration--color-palette)
8. [Responsive Design](#8-responsive-design)
9. [Services & API Calling Pattern](#9-services--api-calling-pattern)
10. [Signals & State Management](#10-signals--state-management)
11. [TypeScript Rules](#11-typescript-rules)
12. [Documentation (JSDoc)](#12-documentation-jsdoc)
13. [Formatting & Linting](#13-formatting--linting)
14. [Git Commit Conventions](#14-git-commit-conventions)
15. [Import Ordering Convention](#15-import-ordering-convention)
16. [Component Pantry Library](#16-component-pantry-library)
17. [Key Utilities Reference](#17-key-utilities-reference)
18. [Common Mistakes to Avoid](#18-common-mistakes-to-avoid)

---

## 1. Tech Stack Overview

| Technology             | Version                    | Purpose                                          |
| ---------------------- | -------------------------- | ------------------------------------------------ |
| **Angular**            | 21                         | Core framework (standalone components, zoneless) |
| **TypeScript**         | 5.9                        | Language (strict mode enabled)                   |
| **Tailwind CSS**       | 3.x                        | Utility-first CSS (used via `@apply` in SCSS)    |
| **SCSS**               | —                          | Preprocessor with BEM naming                     |
| **RxJS**               | 7.8                        | Reactive programming for API calls               |
| **Auth0**              | 2.3                        | Authentication & authorization                   |
| **SSR**                | Angular SSR                | Server-side rendering with hydration             |
| **Component Pantry**   | `@ntv360/component-pantry` | Internal shared UI component library             |
| **Leaflet**            | 1.9                        | Maps integration                                 |
| **ApexCharts**         | 5.x                        | Charts & data visualization                      |
| **Husky + Commitlint** | —                          | Git hooks & commit message enforcement           |
| **Prettier**           | 3.x                        | Code formatting                                  |

> **Key architectural decisions:**
>
> - **Zoneless change detection** — We use `provideZonelessChangeDetection()` instead of Zone.js. All UI updates are driven by **signals**.
> - **Standalone components** — No `NgModule`s. Every component is `standalone: true`.
> - **SSR + Hydration** — The app renders on the server first, then hydrates on the client.

---

## 2. Getting Started

### Prerequisites

- Node.js (LTS recommended)
- npm

### Setup Steps

```bash
# 1. Clone the repository
git clone <repo-url>
cd ncompasstv-dashboard

# 2. Install dependencies
npm install

# 3. Copy the environment file
cp .env.example .env
# Then fill in these required values:
#   - AWS_API_URL (backend API URL)
#   - AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_AUDIENCE
#   - ALLOWED_ORIGIN

# 4. Start the dev server
npm run start
```

### Available Scripts

| Command                | Purpose                          |
| ---------------------- | -------------------------------- |
| `npm run start`        | Start the dev server             |
| `npm run build`        | Production build                 |
| `npm test`             | Run unit tests (Karma + Jasmine) |
| `npm run pretty`       | Format all files with Prettier   |
| `npm run pretty:check` | Check formatting without fixing  |

---

## 3. Folder Architecture

```
src/
└── app/
    ├── core/              ← App-wide infrastructure (ONE instance in the whole app)
    │   ├── guards/        ← Route guards (authGuard, guestGuard)
    │   ├── services/      ← Global API services (auth, licenses, users, dealers, hosts, export)
    │   ├── dto/           ← Data Transfer Objects for API requests/responses
    │   └── index.ts       ← Barrel file — re-exports everything for clean imports
    │
    ├── shared/            ← Reusable "dumb" components, utilities, and types
    │   ├── components/    ← UI building blocks (table, button, autocomplete, modals, etc.)
    │   ├── constants/     ← App-wide constant values (colors, icons, timezones)
    │   ├── directives/    ← Custom attribute directives (click-outside, copy)
    │   ├── interfaces/    ← Shared TypeScript interfaces (table, media, stats, city)
    │   ├── pipes/         ← Transform pipes (duration-formatter, file-size, kebab-case)
    │   ├── utils/         ← Helper functions (withLoading, Logger, query-builder, etc.)
    │   ├── validators/    ← Custom form validators
    │   └── index.ts       ← Barrel file
    │
    ├── features/          ← Feature modules — each is a "page" or domain area
    │   ├── advertisers/   ← CRUD for advertisers
    │   ├── auth/          ← Login + Auth0 callback
    │   ├── dashboard/     ← Main dashboard view
    │   ├── dealers/       ← Dealer management
    │   ├── hosts/         ← Host location management
    │   ├── licenses/      ← License management
    │   ├── media-library/ ← Media asset management
    │   ├── screens/       ← Screen/player management
    │   ├── users/         ← User management
    │   └── index.ts       ← Barrel file
    │
    └── layout/            ← Layout wrappers
        ├── authenticated/ ← Layout for logged-in users
        ├── public/        ← Layout for guest/unauthenticated pages
        └── main-layout/   ← Main shell (sidebar + header + router-outlet)
```

### What goes where?

| If you're creating…                    | Put it in…                                        |
| -------------------------------------- | ------------------------------------------------- |
| A new page/feature (e.g., "Reports")   | `features/reports/`                               |
| A reusable UI component (e.g., "Chip") | `shared/components/chip/`                         |
| A global API service                   | `core/services/`                                  |
| A helper function                      | `shared/utils/`                                   |
| A new interface/type                   | `shared/interfaces/` or co-located in the feature |
| A route guard                          | `core/guards/`                                    |
| A layout wrapper                       | `layout/`                                         |

### Feature Module Internal Structure

Each feature folder follows this pattern:

```
features/licenses/
├── licenses.component.ts          ← Main "smart" component (the page)
├── licenses.component.html        ← Template
├── licenses.component.scss        ← Styles (BEM + @apply)
├── licenses.component.spec.ts     ← Unit tests
├── components/                    ← Sub-components specific to this feature
│   ├── single-license/
│   ├── settings/
│   └── installation/
├── services/                      ← Feature-specific API services
│   └── licenses/
│       └── licenses.service.ts
├── interfaces/                    ← Feature-specific types
├── constants/                     ← Feature-specific constants (columns, stats config)
└── index.ts                       ← Barrel file
```

---

## 4. Path Aliases

Never use deep relative paths like `../../../core/services/auth`. Use these aliases defined in `tsconfig.json`:

| Alias         | Resolves To             | Example                                                                             |
| ------------- | ----------------------- | ----------------------------------------------------------------------------------- |
| `@core`       | `app/core/index.ts`     | `import { AuthService } from '@core';`                                              |
| `@core/*`     | `app/core/*`            | `import { AuthService } from '@core/services/auth/auth.service';`                   |
| `@shared`     | `app/shared/index.ts`   | `import { TableComponent } from '@shared';`                                         |
| `@shared/*`   | `app/shared/*`          | `import { Logger } from '@shared/utils';`                                           |
| `@features`   | `app/features/index.ts` | `import { LicensesComponent } from '@features';`                                    |
| `@features/*` | `app/features/*`        | `import { LoginComponent } from '@features/auth';`                                  |
| `@layouts`    | `app/layout/index.ts`   | `import { MainLayoutComponent } from '@layouts/main-layout/main-layout.component';` |

> **Barrel files (`index.ts`)** — Each major folder has an `index.ts` that re-exports its contents. When you create a new service/component, **add it to the relevant `index.ts`** so it can be imported cleanly.

---

## 5. Component Anatomy

Every component in this project is a **standalone Angular component**. Here's the standard structure:

```typescript
/** Angular Imports */
import { Component, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Local Imports */
import { SomeService } from '@core';
import { Logger, withLoading } from '@shared/utils';

@Component({
    selector: 'app-my-feature', // Always prefixed with 'app-'
    standalone: true, // Always standalone
    imports: [
        // Declare what this component uses
        SomeSharedComponent,
        SomeDirective,
    ],
    templateUrl: './my-feature.component.html',
    styleUrl: './my-feature.component.scss',
})
export class MyFeatureComponent {
    /** Injected services — use inject() not constructor DI */
    private myService = inject(SomeService);
    private destroyRef = inject(DestroyRef);

    /** Signals for reactive state */
    protected isLoading = signal<boolean>(false);
    protected data = signal<MyData[]>([]);

    /** JSDoc for every method */
    public fetchData(): void {
        this.myService
            .getAll()
            .pipe(
                withLoading(this.isLoading),
                catchError((error: unknown) => {
                    Logger.error('MyFeatureComponent', 'Failed to fetch data:', error);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.data.set(this.mapData(response.data));
                },
            });
    }
}
```

### Key Rules

1. **`standalone: true`** — Every component, always.
2. **`inject()` over constructor injection** — Use `inject()` for all dependencies.
3. **Signals for all state** — No `BehaviorSubject` for UI state; use `signal()` and `computed()`.
4. **`selector: 'app-...'`** — Components always use the `app-` prefix.

---

## 6. Styling — Tailwind + SCSS + BEM

This is one of the most important conventions in this project. We combine three tools:

### The Golden Rule

> **Use Tailwind `@apply` inside SCSS files with BEM class names. Never put long Tailwind utility chains directly in HTML.**

### ✅ Correct

**SCSS file (`my-component.component.scss`):**

```scss
.my-component {
    @apply flex flex-col gap-5 p-5;

    &__header {
        @apply flex justify-between items-center;
    }

    &__title {
        @apply text-lg font-bold text-primary-main;
    }

    &__content {
        @apply mt-5 bg-white rounded-[20px] shadow-main p-5;
    }

    &__button {
        @apply px-4 py-2 bg-accent-main text-white rounded-md;

        &--disabled {
            @apply opacity-50 cursor-not-allowed;
        }
    }
}
```

**HTML template:**

```html
<div class="my-component">
    <div class="my-component__header">
        <h2 class="my-component__title">Title</h2>
    </div>
    <div class="my-component__content">
        <button class="my-component__button my-component__button--disabled">Click</button>
    </div>
</div>
```

### ❌ Wrong — Inline Tailwind in HTML

```html
<!-- DON'T DO THIS -->
<div class="flex flex-col gap-5 p-5">
    <div class="flex justify-between items-center">
        <h2 class="text-lg font-bold text-blue-900">Title</h2>
    </div>
</div>
```

### BEM Quick Reference

| Concept      | Pattern                     | Example                        |
| ------------ | --------------------------- | ------------------------------ |
| **Block**    | `.block`                    | `.card`                        |
| **Element**  | `.block__element`           | `.card__header`, `.card__body` |
| **Modifier** | `.block__element--modifier` | `.card__button--active`        |

In SCSS, use the `&` parent selector to write BEM cleanly:

```scss
.card {
    &__header { ... }      // → .card__header
    &__body { ... }        // → .card__body
    &__button {
        &--active { ... }  // → .card__button--active
    }
}
```

### When inline Tailwind IS acceptable

**Small, one-off utility adjustments** directly in templates are okay when the style is trivial and doesn't warrant a BEM class:

```html
<!-- Acceptable: simple inline utility for a one-off -->
<span class="text-xs text-gray-500">Some note</span>

<!-- Also acceptable inside @for loops for small tag styling -->
<span class="bg-red-400 text-white py-[1px] px-[10px] rounded-full">{{ tag }}</span>
```

---

## 7. Tailwind Configuration & Color Palette

Our `tailwind.config.js` defines a rich custom color palette. **Always use these semantic color tokens** instead of generic Tailwind colors.

### Primary Colors

| Token              | Hex       | Usage                                   |
| ------------------ | --------- | --------------------------------------- |
| `primary-main`     | `#091635` | Primary dark navy — body text, headings |
| `accent-main`      | `#8DCB2C` | Green accent — primary actions, buttons |
| `danger-main`      | `#E83E3E` | Red — destructive actions, errors       |
| `warning-main`     | `#FFA500` | Orange — warnings                       |
| `success-main`     | `#3ADB30` | Green — success states                  |
| `information-main` | `#095AF3` | Blue — informational                    |

### Using Colors in SCSS

```scss
.my-element {
    @apply text-primary-main; // Dark navy text
    @apply bg-accent-main; // Green background
    @apply border-danger-main; // Red border
    @apply text-primary-500; // Medium gray text (use scale 50-950)
    @apply bg-accent-50; // Very light green background
}
```

### Scale Convention

Each color has shades from `30` to `950`:

- `30–100` — Very light backgrounds/tints
- `200–400` — Medium tones, borders, hover states
- `500–700` — Primary usage
- `800–950` — Very dark shades

### Typography & Text Sizes

The project uses **Nunito** as the primary font (configured via `tailwind.config.js` and loaded in `styles.scss`).

Since we rely on Tailwind CSS for text sizing, please follow these standard utility classes for consistency across the application:

| Class | Size | Typical Usage |
| --- | --- | --- |
| `text-xs` | 12px | Small notes, tags, helper text, timestamps |
| `text-sm` | 14px | Subtext, secondary table data, smaller descriptions |
| `text-base` | 16px | **Default body text**, standard paragraphs, inputs (`p`) |
| `text-lg` | 18px | Page subheaders, card titles, important emphasized text |
| `text-xl` | 20px | Main page headers (`h2`), large modal titles |
| `text-2xl` | 24px | Primary page headers (`h1`), prominent numbers/stats |
| `text-3xl` | 30px | Large stats, hero section headings |

> **Pro-tip:** Use `font-bold`, `font-semibold`, or `font-medium` alongside these size classes to establish a clear visual hierarchy.

### Custom Shadow

```scss
.my-card {
    @apply shadow-main; // Uses the project's standard shadow
}
```

Or use the global CSS classes:

- `.custom-shadow` — Standard card shadow
- `.custom-shadow-lg` — Larger shadow

### Global Utility Classes (from `styles.scss`)

| Class             | What it does                  |
| ----------------- | ----------------------------- |
| `.layout-spacing` | Standard page padding (`p-5`) |
| `.ntv-card`       | Standard card padding (`p-5`) |
| `.main-btn`       | Flex + gap for button groups  |

---

## 8. Responsive Design

The project follows a **desktop-first** approach. We add responsive overrides using Tailwind's `max-*` variants.

### Breakpoints

| Token    | Max-width | Use for                                             |
| -------- | --------- | --------------------------------------------------- |
| `max-lg` | < 1024px  | Major layout stacking (sidebar/main)                |
| `max-md` | < 768px   | Secondary stacking, grid reduction, header collapse |
| `nav`    | 1480px    | Custom navigation breakpoint                        |

### How to Apply

**Always add `max-*` on a new line below the desktop `@apply`:**

```scss
.my-layout {
    @apply flex gap-5;
    // Stack vertically on tablet
    @apply max-lg:flex-col;
}

.my-grid {
    @apply grid grid-cols-4 gap-4;
    @apply max-lg:grid-cols-3 max-md:grid-cols-2;
}
```

### Important Rules

1. **Only modify `.scss` files** — don't add responsive classes in HTML
2. **Never remove desktop styles** — only append `max-*` overrides
3. **Don't use `@media` queries** — use Tailwind's `max-*:` prefixes instead
4. **Add a comment** above each responsive line explaining the change

---

## 9. DTOs (Data Transfer Objects)

We use DTOs to define the structure of data sent to and received from the API. These should be kept separate from UI interfaces.

Location: `src/app/core/dto/`

### Usage Pattern

Always use these DTOs in your services and components when dealing with raw API payloads.

```typescript
// Example usage in a component
const updatedInfo = this.form().getRawValue() as UpdateUserDto;
```

---

## 10. Shared UI Components

While we use the **Component Pantry**, we also have a collection of custom shared components in `src/app/shared/components`.

| Component                 | selector              | Purpose                                                                |
| ------------------------- | --------------------- | ---------------------------------------------------------------------- |
| `AutocompleteComponent`   | `app-autocomplete`    | Custom searchable selection dropdown (temporary replace for pantry)    |
| `ButtonComponent`         | `app-button`          | Wrapper for standard buttons with loading and icon support             |
| `DataTableComponent`      | `app-table`           | Feature-rich table with sorting, pagination, and custom cell rendering |
| `SearchbarComponent`      | `app-searchbar`       | Standard search input with debounce                                    |
| `StatsCardComponent`      | `app-stats-card`      | Dashboard stats visualization                                          |
| `AvatarUploaderComponent` | `app-avatar-uploader` | Profile picture upload with preview                                    |
| `DataPageComponent`       | `app-data-page`       | Layout wrapper for pages displaying data/tables                        |
| `GoogleMapsComponent`     | `app-google-maps`     | Wrapper for Google Maps integration                                    |
| `TerritoryMapComponent`   | `app-territory-map`   | Interactive map for territory selection                                |

### Component Usage Rules

1. **Prefer signal-based inputs/outputs** (`input()`, `output()`, `model()`).
2. **Follow BEM styling** in the `.scss` file.
3. **Export from `shared/components/index.ts`**.

---

## 11. Services & API Calling Pattern

### Service Structure

Services are `@Injectable({ providedIn: 'root' })` and use `inject(HttpClient)`:

```typescript
@Injectable({ providedIn: 'root' })
export class LicensesService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/licenses';

    /** JSDoc is mandatory */
    public getAll(): Observable<PaginatedResponse<ApiLicense>> {
        return this._http.get<PaginatedResponse<ApiLicense>>(this._baseUrl);
    }

    public getById(id: string): Observable<ApiLicense> {
        return this._http.get<ApiLicense>(`${this._baseUrl}/${id}`);
    }

    public create(data: CreateLicenseDto): Observable<ApiLicense> {
        return this._http.post<ApiLicense>(this._baseUrl, data);
    }

    public update(id: string, data: UpdateLicenseDto): Observable<ApiLicense> {
        return this._http.put<ApiLicense>(`${this._baseUrl}/${id}`, data);
    }

    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`);
    }
}
```

### The Standard API Call Pattern (in Components)

Every API call in a component **must** follow this exact pattern:

```typescript
this.service
    .method(params)
    .pipe(
        // 1️⃣ Manage loading state automatically
        withLoading(this.isLoading),

        // 2️⃣ Handle errors with Logger
        catchError((error: unknown) => {
            Logger.error('MyComponent', 'Failed to fetch data:', error);
            return EMPTY;
        }),

        // 3️⃣ Auto-unsubscribe on destroy
        takeUntilDestroyed(this.destroyRef),
    )
    .subscribe({
        next: (response) => {
            // 4️⃣ Map API data → UI data
            this.data.set(this.mapData(response.data));
        },
    });
```

### Required Injections

```typescript
private destroyRef = inject(DestroyRef);
protected isLoading = signal<boolean>(false);
```

### Required Imports

```typescript
import { inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';
import { Logger, withLoading } from '@shared/utils';
```

### Data Mapping Pattern

Always use a dedicated mapping function — never transform data inline in `subscribe`:

```typescript
/**
 * Maps API license data to the UI model.
 * @param data - Raw API response data
 * @returns Mapped UI-ready data
 */
public mappedLicenseData(data: ApiLicense[]): UILicense[] {
    return data.map((license) => ({
        id: license.licenseId ?? '',
        licenseKey: license.licenseKey ?? '',
        host: license.hostLocation?.businessName,
        // ... more fields
    }));
}
```

### Common Variants

**Concurrent requests (`forkJoin`):**

```typescript
forkJoin({
    users: this.userService.getAll(),
    roles: this.roleService.getAll(),
}).pipe(
    withLoading(this.isLoading),
    catchError((error) => {
        Logger.error('MyComponent', 'Error:', error);
        return EMPTY;
    }),
    takeUntilDestroyed(this.destroyRef),
).subscribe({ ... });
```

**Reactive search (`switchMap`):**

```typescript
toObservable(this.searchKey)
    .pipe(
        distinctUntilChanged(),
        filter((val) => !!val),
        switchMap((val) =>
            this.service.search(val).pipe(
                withLoading(this.isLoading),
                catchError((error) => {
                    Logger.error('MyComponent', 'Search failed:', error);
                    return EMPTY;
                }),
            ),
        ),
        takeUntilDestroyed(this.destroyRef),
    )
    .subscribe({ next: (data) => this.results.set(data) });
```

---

## 12. Signals & State Management

We use **Angular Signals** for all component state (no `BehaviorSubject` for UI state).

### Signal Basics

```typescript
// Writable signal — the reactive "variable"
protected count = signal<number>(0);

// Read: call it like a function
const current = this.count();       // → 0

// Write
this.count.set(5);                  // → replace value
this.count.update(v => v + 1);     // → derive from previous

// Computed — derived read-only signal
protected doubled = computed(() => this.count() * 2);
```

### In Templates

Use the **built-in control flow** syntax (not `*ngIf`/`*ngFor`):

```html
<!-- Conditional rendering -->
@if (isLoading()) {
<app-skeleton-loader />
} @else {
<div>{{ data() }}</div>
}

<!-- Loops -->
@for (item of items(); track item.id) {
<div>{{ item.name }}</div>
}

<!-- Deferred loading -->
@defer (on timer(0)) {
<heavy-component />
} @placeholder {
<div class="h-10 w-32 bg-slate-100 animate-pulse rounded-md"></div>
}
```

> **Important:** Always use `@if`, `@for`, `@switch` — never `*ngIf`, `*ngFor`, `*ngSwitch`. Those are legacy syntax.

---

## 13. TypeScript Rules

| Rule                            | Details                                                                     |
| ------------------------------- | --------------------------------------------------------------------------- |
| **Strict mode**                 | `strict: true` is enabled. Never bypass with `// @ts-ignore`.               |
| **No `any`**                    | Use `unknown` and narrow the type, or define a proper interface.            |
| **Explicit return types**       | Every function must declare its return type.                                |
| **Path aliases**                | Always use `@core`, `@shared`, `@features`, `@layouts`.                     |
| **Private prefix**              | Use `_` prefix for private service fields (e.g., `private readonly _http`). |
| **`inject()` over constructor** | Use `inject()` for dependency injection.                                    |

---

## 14. Documentation (JSDoc)

**Mandatory** for all classes, methods, functions, and interfaces.

```typescript
/**
 * Retrieves a single license by its ID.
 *
 * @param id - Unique identifier of the license
 * @returns Observable of the license data
 */
public getById(id: string): Observable<ApiLicense> {
    return this._http.get<ApiLicense>(`${this._baseUrl}/${id}`);
}
```

### Minimum Requirements

- **Description** — What does it do?
- **`@param`** — Every parameter, its type, and purpose
- **`@returns`** — What it returns (skip if `void`)
- **`@throws`** — If it can throw errors
- **`@example`** — For complex logic

---

## 15. Formatting & Linting

### Prettier Configuration

| Setting               | Value                                        |
| --------------------- | -------------------------------------------- |
| Tab width             | 4 spaces                                     |
| Quotes                | Single quotes (`'`)                          |
| Trailing commas       | All                                          |
| Print width           | 100 characters                               |
| HTML parser           | Angular                                      |
| Auto-organize imports | Yes (via `prettier-plugin-organize-imports`) |

### Commands

```bash
# Format everything
npm run pretty

# Check if files are formatted (CI)
npm run pretty:check

# Format only staged files (pre-commit)
npm run pretty:staged
```

### Before Every PR

```bash
npm run pretty        # Format
npm test              # Run tests
```

---

## 16. Git Commit Conventions

We use **Commitlint** with Husky to enforce commit message standards.

### Format

```
type: Subject in sentence case
```

### Allowed Types

| Type      | When to use                       |
| --------- | --------------------------------- |
| `feat`    | A new feature                     |
| `feature` | Same as `feat` (alias)            |
| `fix`     | A bug fix                         |
| `chore`   | Maintenance, refactoring, tooling |

### Rules

1. **Sentence case** — The subject must start with a capital letter (e.g., `feat: Add new dashboard widget`)
2. **No period at the end** — Don't end with `.`
3. **Imperative mood** — "Add feature" not "Added feature"

### Examples

```bash
# ✅ Good
git commit -m "feat: Add license export button"
git commit -m "fix: Resolve table pagination bug"
git commit -m "chore: Update dependencies"

# ❌ Bad
git commit -m "feat: add license export button"    # lowercase
git commit -m "feat: Added the export button."     # past tense, period
git commit -m "update: Fix something"              # invalid type
```

---

## 17. Import Ordering Convention

Organize imports in three groups, separated by blank lines:

```typescript
/** Angular Imports */
import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

/** Third-Party Imports */
import { provideAuth0 } from '@auth0/auth0-angular';
import { Observable } from 'rxjs';

/** Local Imports */
import { AuthService } from '@core';
import { TableComponent } from '@shared';
import { UILicense } from './interfaces';
```

> Prettier auto-sorts imports within groups, but **add the comment headers manually** to keep the groups clear.

---

## 18. Component Pantry Library

We use `@ntv360/component-pantry` — our internal shared UI library. Components you'll encounter:

| Component                 | Import            | Usage                    |
| ------------------------- | ----------------- | ------------------------ |
| `<ntv-button>`            | `Button`          | Primary button component |
| `<ntv-date-range-picker>` | `DateRangePicker` | Date range selection     |
| `<ntv-tabs>`              | _(from pantry)_   | Tab navigation           |
| `<ntv-stepper>`           | _(from pantry)_   | Step-by-step wizard      |

Import from the package directly:

```typescript
import { Button, DateRangePicker } from '@ntv360/component-pantry';
```

Tailwind also scans the pantry's files for classes (see `content` in `tailwind.config.js`).

---

## 19. Key Utilities Reference

### `withLoading(signal)` — Auto Loading State

Located: `@shared/utils/with-loading.util.ts`

Sets a signal to `true` on subscription, `false` on complete/error.

```typescript
this.service.getData().pipe(
    withLoading(this.isLoading),
).subscribe({ ... });
```

### `Logger` — Structured Logging

Located: `@shared/utils/logger.util.ts`

```typescript
Logger.log('MyComponent', 'Data loaded successfully', data);
Logger.error('MyComponent', 'Failed to load:', error);
Logger.warn('MyComponent', 'Deprecated API used');
Logger.info('MyComponent', 'Cache hit');
```

Always use the **component class name** as the first argument (context tag).

### Other Utilities

| Utility                 | File                               | Purpose                     |
| ----------------------- | ---------------------------------- | --------------------------- |
| `queryBuilder`          | `query-builder.util.ts`            | Builds API query params     |
| `searchHandler`         | `search-handler.util.ts`           | Client-side search logic    |
| `formBuilder`           | `form-builder.util.ts`             | Dynamic form generation     |
| `calculateArea`         | `calculate-area.util.ts`           | Geographic area calculation |
| `comparePassword`       | `compare-password.util.ts`         | Password matching           |
| `getLocationFromCoords` | `get-location-from-coords.util.ts` | Reverse geocoding           |

---

## 20. Common Mistakes to Avoid

| ❌ Mistake                              | ✅ Do this instead                            |
| --------------------------------------- | --------------------------------------------- |
| Putting Tailwind classes inline in HTML | Use `@apply` in SCSS with BEM classes         |
| Using `*ngIf` / `*ngFor`                | Use `@if {}` / `@for {} track ...`            |
| Using constructor injection             | Use `inject()`                                |
| Using `any` type                        | Define a proper interface or use `unknown`    |
| Deep relative imports (`../../../`)     | Use path aliases (`@core`, `@shared`)         |
| Forgetting `takeUntilDestroyed`         | Always add it as the last pipe operator       |
| Forgetting JSDoc                        | Add it on every class, method, and interface  |
| Using `console.log` directly            | Use `Logger.log()` / `Logger.error()`         |
| Forgetting to add to barrel file        | Export new items from the relevant `index.ts` |
| Using `BehaviorSubject` for UI state    | Use `signal()` and `computed()`               |
| Using `@media` queries in SCSS          | Use Tailwind's `max-lg:` / `max-md:` variants |
| Committing without formatting           | Run `npm run pretty` before committing        |

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────┐
│  FILE STRUCTURE                                 │
│  core/     → Global services, guards            │
│  shared/   → Reusable components, utils, pipes  │
│  features/ → Feature pages + sub-components     │
│  layout/   → App shell (sidebar, header)        │
├─────────────────────────────────────────────────┤
│  STYLING                                        │
│  SCSS + BEM class names                         │
│  Tailwind via @apply (NOT inline in HTML)        │
│  Responsive: max-lg, max-md (desktop-first)     │
├─────────────────────────────────────────────────┤
│  API CALLS                                      │
│  .pipe(                                         │
│      withLoading(signal),                       │
│      catchError → Logger.error + EMPTY,         │
│      takeUntilDestroyed(destroyRef),            │
│  )                                              │
├─────────────────────────────────────────────────┤
│  COMMITS                                        │
│  feat|fix|chore: Sentence case subject          │
└─────────────────────────────────────────────────┘
```

---

> **Questions?** Don't hesitate to ask your team lead. Happy coding! 🚀
