# App switcher handoff

**Status:** Built with dummy data
**Design source:** "NTV360 shared app switcher plan" (Dashboard V2 mock-up, grid panel)

## Screens and files

| Screen                             | Address            | Component                                                            |
| ---------------------------------- | ------------------ | -------------------------------------------------------------------- |
| Header icon and panel (every page) | all signed-in page | `src/app/shared/components/app-switcher/`                            |
| Placement in the header            | all signed-in page | `src/app/layout/main-layout/components/navbar/` (desktop and mobile) |

## Who can open it

| Role         | Access                                    |
| ------------ | ----------------------------------------- |
| Super Admin  | Sees every app the registry returns       |
| Dealer Admin | Same panel; the registry filters the list |
| Dealer       | Same panel; the registry filters the list |

The component does no permission logic. The registry API must return only the apps the user can open. The mock returns the same 26 apps to every role.

## Calls

| State    | Method and address          | Request type          | Reply type                           | Used for                               |
| -------- | --------------------------- | --------------------- | ------------------------------------ | -------------------------------------- |
| Proposed | `GET /api/apps`             | none                  | `ApiSingleResponse<ApiAppRegistry>`  | Categories, apps and default favorites |
| Proposed | `GET /api/me/app-favorites` | none                  | `ApiSingleResponse<ApiAppFavorites>` | The user's pinned app ids              |
| Proposed | `PUT /api/me/app-favorites` | `SaveAppFavoritesDto` | `ApiSingleResponse<ApiAppFavorites>` | Saving pins and unpins                 |

Interfaces: `src/app/core/services/app-switcher/app-switcher.interfaces.ts`
Service: `src/app/core/services/app-switcher/app-switcher.service.ts`
Mock handlers: `src/app/core/mocks/app-switcher.mock.ts`

### Examples

`GET /api/apps`

```json
{
    "data": {
        "categories": [{ "id": "screens", "name": "Screens", "order": 2 }],
        "apps": [
            {
                "id": "dash2",
                "name": "Dashboard V2",
                "category": "screens",
                "icon": "monitor",
                "url": "https://dash2.example.test",
                "order": 5,
                "status": "live"
            }
        ],
        "defaultFavorites": ["dash2", "dash1", "pulse"]
    }
}
```

`PUT /api/me/app-favorites`

```json
{ "appIds": ["dash2", "pulse"] }
```

## Field rules

| Field    | Required | Limit                    | Unique | Notes                                                              |
| -------- | -------- | ------------------------ | ------ | ------------------------------------------------------------------ |
| `id`     | Yes      | Stable, never reused     | Yes    | Each app passes its own id as `currentAppId`                       |
| `url`    | Yes      | Full address             | No     | Resolved per environment by the API; the component never builds it |
| `icon`   | Yes      | Icon-set name            | No     | Not an image address                                               |
| `status` | Yes      | `live`, `beta`, `hidden` | No     | `hidden` apps are not returned in the panel                        |
| `appIds` | Yes      | Known app ids            | Yes    | The mock drops ids it does not know                                |

## Behaviour

- Opens from the 9-dot icon in the header; closes on Esc, outside click or after picking an app.
- The icon is drawn in the component, not taken from the sprite, so it looks the same in every app: nine outlined squares with a crimson-to-orange gradient and a filled centre square. On hover the squares pop outward from the centre; while the panel is open the icon turns 45°. Both motions are off when the user asks for reduced motion.
- Search filters by app name and category; `/` focuses the search box.
- Favorites first, then categories in the order the API gives, each with an app count.
- Edit pins and unpins apps and saves through the API; a failed save puts the pin back.
- Arrow keys move between tiles; focus returns to the icon on close.
- The current app shows "You're here"; picking it just closes the panel.
- If the registry cannot be loaded, the panel shows the `fallbackApps` list and a notice.
- Variants through the `variant` setting: `grid` (default), `list`, `palette` (Ctrl/Cmd + K). Only `grid` is wired in the header today.
- Mobile: the panel is full width below 640px, and the icon also sits next to the menu button.

## Differences from the design

- Seven apps show their own logo (Dashboard V1, Dashboard V2, GBP Tool, Knowledge Base, Prospect Analyzer, Proposal Builder, Pulse HQ), from `public/assets/app-switcher/`. Every other app shows the NTV360 logo (`ntv-logo.svg`, set as `APP_SWITCHER_DEFAULT_LOGO` in `app-switcher.constants.ts`) until it has a logo of its own.
- `logo`, `logoFill` and `logoOnDark` are **Proposed** fields on each app in `GET /api/apps`; the API must return them, or the pantry must bundle the logos.
- Dashboard V2 sits on a white tile, as in the latest design image. Its logo has white parts, so it may need a dark tile if the final artwork differs.
- Tiles show no "Beta" label, as in the design image. `status: 'beta'` is still returned by the API but is not shown.
- The mock-up's `theme` setting is not built. The panel follows the host's light and dark mode through the app's theme tokens.
- "Open all tools" does nothing; where it goes before the hub exists is an open question.
- The account strip says "Signed in"; the "one account, all apps" text is only a tooltip.

## Dummy data only

- All 26 apps, the five categories (DMS, Screens, Internal, Flyers, Public) and their statuses.
- Pinned apps live in memory and reset on reload.
- Every app's address is a placeholder page on the dashboard's own site: `/apps/<id>/`, for example `/apps/hr/` for HR Tool. Dashboard V2 points at `/dashboard`. The real registry will give each app's real address instead.
- Picking an app loads its placeholder page in the same tab, on the same site (for example `localhost:7001`). Each placeholder page has its own copy of the switcher, pointing at the same addresses, so you can move between all 26 apps and back to the dashboard.
- Twelve apps show the pages designed from screenshots: Prospect Analyzer, Dashboard V1, Proposal Builder, GBP Tool, HR Tool, NTV360 Template Library, Franchise Template, NTV360 SEO Checkup, Case Studies Dashboard, and copies of the NTV360 Main Site, NTV360 Franchise and NTV360 NCTVWORKph home pages. The other thirteen show a text page with the app name.
- The pages are built files in `public/apps/`, made from the source in `placeholder-apps/`. To change one, edit its folder in `placeholder-apps/`, run `npm install` once and then `npm run publish` there (or `npm run publish -- hr-tool` for one app), and restart `ng serve` so the dashboard picks up new files. `npm run start:<folder>` runs one Angular placeholder on its own port while editing; its switcher links do not work there. Nothing uses the private package registry. A developer replacing a placeholder with a real app can move its folder out and give it its own `package.json`.
- The copies of the public sites use made-up names, phone number and email in place of the real ones, and their job-application and video links are blank. They still load fonts from Google Fonts. `public/apps/` adds about 16 MB to the dashboard build, mostly photos on the Main Site copy.

## Not built and not tested

- The `theme`, and `fallbackApps` bundled list (the input exists but the header passes none).
- The Angular library and web-component builds for the pantry; this is an in-app component only.
- Unit tests; only a manual check in the browser (open, search, Esc, dark mode).
- The `list` and `palette` variants, and edit mode, were not checked on screen.
- Single sign-on across apps, which the switcher assumes.

## Questions for developers

- Do all apps share one login today?
- Which of the 26 apps are not Angular, and which Angular versions do they use?
- Should users see apps they cannot open greyed out, or not at all?
- Same tab or new tab when switching?
- Where should "Open all tools" go until the hub exists?
- Who adds or edits an app in the registry?
