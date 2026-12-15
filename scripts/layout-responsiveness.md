# Layout & Responsiveness Audit Report

## 1. Executive Summary

This audit assesses the responsiveness and layout architecture of the NCompassTV Dashboard workspace. The analysis reveals a highly fragmented approach to responsiveness. While Tailwind CSS is configured, its utility-driven breakpoint system (`sm:`, `md:`, `lg:`) is severely underutilized. Instead, the application relies on component-scoped SCSS files heavily populated with hardcoded pixel values, custom `calc()` widths, and ad-hoc `@media` queries.

This approach poses a **High Risk** to scalability, maintainability, and mobile responsiveness. Achieving a consistent cross-device experience requires standardizing the layout system, consolidating breakpoints, and shifting responsive logic to the framework level (Tailwind).

---

## 2. Common Layout System Detected

- **Primary Paradigm**: Flexbox (`display: flex`) is extensively used within individual Angular components.
- **Secondary Paradigm**: CSS Grid is used sparingly (e.g., `playlist-grid`, `content-grid`).
- **Tailwind CSS**: Present and configured, but used primarily for static styling (colors, typography). Its responsive classes are rarely applied.
- **Global Variables**: While CSS variables are heavily used for colors (as seen in `tailwind.config.js`), there is an absence of shared SCSS layout variables, SASS mixins, or CSS layout tokens (e.g., `--container-width`, `--spacing-md`).

---

## 3. Standard Breakpoint Map (Current vs. Intended)

### Intended Design System (Inferred)

Based on the `tailwind.config.js`, the system defaults to standard Tailwind breakpoints, with one custom addition for large navigations:

- `sm`: 640px
- `md`: 768px
- `lg`: 1024px
- `xl`: 1280px
- `2xl`: 1536px
- `nav`: 1601px (Custom addition)

### Actual Implementation

The application largely bypasses the intended Tailwind design system. Component SCSS files introduce their own arbitrary breakpoints, leading to fragmentation.

---

## 4. Deviating Media Queries

A search for `@media` across the workspace highlights inconsistent manual breakpoint usage instead of a unified mixin or utility class:

- **1280px**: `preview-details.component.scss` (Matches Tailwind `xl` but implemented manually)
- **1220px**: `table-toolbar.component.scss` (Custom, non-standard)
- **640px**: `create-new-user.component.scss` (Matches Tailwind `sm` but implemented manually)
- **480px**: `login.component.scss` (Custom mobile breakpoint)
- **Hover / Accessibility Overrides**: Many components correctly implement `@media (prefers-reduced-motion: reduce)` and `@media (hover: hover)`.

---

## 5. Files with Inconsistent Responsive Behavior

| File                                                                                 | Issue / Reason                                                                                                                          | Risk Level |
| :----------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- | :--------- |
| `src/styles.scss`                                                                    | Heavy use of `!important` for widths (`max-width: none !important`, `width: 100% !important`). Hardcoded `min-width: 200px` repeatedly. | High       |
| `src/app/features/locator/components/locator-sidebar/locator-sidebar.component.scss` | Uses `calc(100vh - 200px)` for height. `100vh` behaves inconsistently on mobile browsers due to dynamic address bars.                   | Medium     |
| `src/app/shared/components/table/table.component.scss`                               | Hardcoded column widths (`width: 30%`, `width: 50%`) which can cause severe overflow on smaller devices.                                | High       |
| `src/app/shared/components/content-grid/content-grid.component.scss`                 | Uses `width: calc((100% - 0.7rem) / 2)` assuming a rigid 2-column layout that won't adapt well to mobile constraints.                   | High       |
| `src/app/shared/components/playlist-grid/playlist-grid.component.scss`               | Highly specific magic numbers (`width: 22px`, `width: 7px`, `min-width: 190px`) forcing rigid structures.                               | Medium     |

---

## 6. Duplicate Responsive Logic

- Multiple files duplicate `@media (prefers-reduced-motion: reduce)` manually.
- Shared container widths are redefined per component rather than using a global utility class. E.g., `max-width: 600px` in both `login.component.scss` and `callback.component.scss`, and `max-width: 860px` in `user-app-toolbar.component.scss`.

---

## 7. Recommended Standardization Strategy

1. **Adopt Tailwind Responsive Utilities**: Eliminate custom `@media` max-width/min-width queries in component SCSS. Replace them with Tailwind's breakpoint prefixes directly in the HTML templates (e.g., `flex-col md:flex-row`).
2. **Centralize Layout Tokens**: If SCSS is required, create a `_variables.scss` or extend `tailwind.config.js` to expose consistent layout tokens (`--container-max-width`, `--sidebar-width`).
3. **Remove Magic Numbers**: Refactor `calc()` widths that enforce specific column counts in favor of CSS Grid `repeat(auto-fit, minmax(...))` or Tailwind grid column responsive utilities (`grid-cols-1 md:grid-cols-2`).
4. **Fix Viewport Heights**: Replace `100vh` with the modern `100dvh` (Dynamic Viewport Height) or Tailwind's `h-dvh` to fix mobile browser UI clipping issues.

---

## 8. Suggested Unified Breakpoint Architecture

To align with modern best practices while accommodating the existing custom `nav` breakpoint, the workspace should standardize strictly on:

- **Mobile (Default)**: `< 640px` (Apply styles without prefixes)
- **Tablet (`sm:`, `md:`)**: `640px` to `1024px`
- **Desktop (`lg:`, `xl:`)**: `1024px` to `1536px`
- **Ultra-Wide (`2xl:`, `nav:`)**: `> 1536px`

**Refactor Execution Path**:

1. Search and destroy raw `@media` queries targeting widths in `.scss` files.
2. Standardize grid components (`content-grid`, `playlist-grid`) to use responsive CSS Grid templates rather than hardcoded percentage maths.
3. Migrate accessibility queries (like `prefers-reduced-motion`) to standard Tailwind modifiers (e.g., `motion-reduce:transition-none`).
