# Rebuild guide: bringing a design into Angular

Design prototypes may be written in another framework (for example React). Their files cannot be
pasted into this app. Treat the design as the **blueprint** and rebuild it here. Coding style is
defined in [CLAUDE.md](../../.claude/CLAUDE.md); this page only covers design work.

## What comes from where

| Part                                                    | Source                                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| Layout, spacing, wording, states, flows                 | The design                                                           |
| Folder structure, routing, services, components, naming | This app                                                             |
| Data                                                    | Existing services first; dummy data only for what does not exist yet |

## Steps for a new page

| Step                                                  | Where                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| 1. Page component (`.ts`, `.html`, `.scss`)           | `src/app/features/<page>/`                                      |
| 2. Interfaces and service, if the page needs new data | `src/app/core/services/<page>/`                                 |
| 3. Dummy data and routes                              | `src/app/core/mocks/<page>.mock.ts`                             |
| 4. Register the dummy routes                          | `src/app/core/mocks/mock-routes.ts`                             |
| 5. Export the component                               | `src/app/features/index.ts`                                     |
| 6. Route and access guard                             | `src/app/app.routes.ts`                                         |
| 7. Menu entry and hidden-for-dealer list              | `src/app/layout/main-layout/constants/navbar-menu.constants.ts` |
| 8. Page title bar                                     | `src/app/layout/main-layout/constants/sub-navbar.constants.ts`  |

A request with no matching dummy route returns an empty result, so a blank table often means a
missing route. Put specific paths before `/:id` paths.

## Reuse these first

| Need                                 | Component                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------- |
| Table                                | `app-table`, with `ng-template ntvTableCell="field"` for custom cells     |
| Search and toolbar buttons           | `app-table-toolbar`                                                       |
| "Show more" line                     | `app-pagination-info`                                                     |
| Summary cards                        | `app-stats-card`, built with `createStatItem`                             |
| Tabs                                 | `app-tabs`                                                                |
| Confirm before a change              | `app-confirmation-modal`                                                  |
| Modal title and description          | `app-modal-heading`                                                       |
| Modal X                              | `app-modal-close`                                                         |
| Label on a dropdown or other control | `app-form-field` (`ntv-input` and `ntv-textarea` take `label` themselves) |
| "Tick this" card in a modal          | `app-checkbox-card`                                                       |
| Modal buttons row                    | `app-modal-actions`, with `MODAL_BUTTONS` for the button looks            |
| Colour picking                       | `app-color-picker`                                                        |
| Success and error messages           | `ToastService`                                                            |
| Buttons, inputs, modals, switches    | `@ntv360/component-pantry`                                                |

Working examples: `features/tags/`, `features/programmatic/`.

## Things that catch people out

- `app-table` adds its own `#` column. Do not add one.
- `app-table` shows no title unless column settings are on. Add a heading, and check you did not
  end up with two.
- Wide tables can hide the last column. Use `[fitToWidth]="true"` and check the actions are visible.
- Cells are sentence-cased by default. Set `noCapitalize: true` for names, keys and tags.
- `app-tabs` has no dark-theme colours, so the active tab disappears on dark pages. Copy the
  override at the end of `features/tools/tools.component.scss`.
- The icon sprite (`public/assets/icons/icons-sprite.svg`) has no brand icons. Check an icon
  exists before using it.
- Disabled-looking outline buttons in dark mode may still be enabled. Check by clicking.
- The window does not scroll; the page area under the menu does. Do not use `min-h-screen` on a
  page, or `window.scrollY`.

## Check before you hand off

- [ ] Each role that can open the page, and one that cannot
- [ ] Light and dark themes
- [ ] A narrow window
- [ ] Loading, empty and error states
- [ ] Every button does something, or the handoff says it does not
- [ ] `npm run build` passes
- [ ] The handoff and status table are updated
