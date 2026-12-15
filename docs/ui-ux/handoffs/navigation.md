# Menus and access handoff

**Status:** Built
**Design source:** Shared design repo, Main version, top navigation

## Files

| Part                                | File                                                            |
| ----------------------------------- | --------------------------------------------------------------- |
| Menu entries and dealer-hidden list | `src/app/layout/main-layout/constants/navbar-menu.constants.ts` |
| Menu rendering and role filter      | `src/app/layout/main-layout/components/navbar/`                 |
| Page title bar                      | `src/app/layout/main-layout/constants/sub-navbar.constants.ts`  |
| Access guards                       | `src/app/app.routes.ts`                                         |
| Placeholder page                    | `src/app/features/coming-soon/`                                 |

## Menu

| Menu    | Entry                                 | Super Admin | Dealer Admin | Dealer |
| ------- | ------------------------------------- | ----------- | ------------ | ------ |
| Network | Dealers                               | Yes         | No           | No     |
| Network | Hosts, Advertisers, Licenses, Locator | Yes         | Yes          | Yes    |
| Network | Users                                 | Yes         | No           | No     |
| Content | Media Library, Playlists              | Yes         | Yes          | Yes    |
| Content | Widgets                               | Yes         | Yes          | Yes    |
| Channel | Channel Manager, Channel Library      | Yes         | Yes          | Yes    |
| Display | Screens, Installations, Tags          | Yes         | Yes          | Yes    |
| Display | Templates                             | Yes         | No           | No     |
| Display | Reports (placeholder)                 | Yes         | No           | No     |
| System  | Tools, Programmatic, Activity Logs    | Yes         | No           | No     |

The table shows what the **menu** displays. Dealers and Dealer Admins have the same menu, matching
the Dealer view design: a Network menu and no System menu. `/activity-logs` still opens for them
by address.

Dealers and Dealer Admins also get their own screens at `/locator` and `/advertisers`
(`dealerViewGuard` in `app.routes.ts`).

## Route guards on the new pages

| Address                   | Guard                                                        |
| ------------------------- | ------------------------------------------------------------ |
| `/tags`                   | Signed in                                                    |
| `/widgets`                | Signed in; Dealers see only their own feeds                  |
| `/reports`                | Signed in; Dealer and Dealer Admin are sent to the Dashboard |
| `/templates`              | As above: Dealer and Dealer Admin are sent to the Dashboard  |
| `/tools`, `/programmatic` | As above, and Super Admin only                               |

Hiding a menu entry is not security. The server must check the role on every call.

## Behaviour changes

- Clicking a menu name now only opens its list. It no longer opens a page directly.
- "Tools" menu was renamed **System**; "Feeds" was replaced by **Widgets**.

## Page scrolling

This applies to every page that shows the top menu.

- The Dashboard has no title bar for any role. Other pages keep theirs.
- The menu and title bar stay still. Only the page area under them scrolls, so the scrollbar starts
  below them.
- The scrolling element is `.main-layout__content`
  (`layout/main-layout/main-layout.component.scss`). The window itself no longer scrolls.
- The title bar shrinks once the page area is scrolled past 50px. It now watches that element.
- New code must not rely on `window.scrollY`, `window.scrollTo` or a `window:scroll` listener.
- The Channels list still saves and restores `window.scrollY`; it also restores each scrolling
  element, which covers the page area.

## Not built and not tested

- Reports has no design, so it shows "This page isn't built yet".
- The menu and layout tests have not been run.
- Scrolling was checked in the browser on Dashboard, Licenses, Dealers, Hosts, Media Library, Tags,
  Tools, Channel Library, Playlists, Screens, Activity Logs and Users. Detail pages, create flows,
  pop-up menus on a scrolled page and "Show More" in the Channels list were not checked.

## Questions for developers and design

1. With no System menu, should Dealers keep access to Activity Logs, and where is its menu entry?
2. Dealers and Dealer Admins no longer see Templates (menu entry hidden and the address redirects
   to the Dashboard), on request. Confirm this is the final rule.
3. Should roles other than Super Admin, Dealer Admin and Dealer (for example Admin) open Widgets?
   The current guard allows them. Dealers now open Widgets too, limited to their own feeds (see
   [widgets.md](./widgets.md)).
