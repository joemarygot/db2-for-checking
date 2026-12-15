# Handoff status

Statuses: **Not started** · **Built with dummy data** · **API agreed** · **Connected**

| Page                             | Status                                                                                                  | Waiting on                                                                                                                                        | Handoff                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Admin Dashboard                  | Built with dummy data (one proposed field)                                                              | Developers: per-month installations, dealer trend                                                                                                 | [dashboard.md](./dashboard.md)                       |
| Dealer Dashboard                 | Built with dummy data                                                                                   | Developers: API                                                                                                                                   | [dealer-dashboard.md](./dealer-dashboard.md)         |
| Dealers (admin)                  | Built with dummy data                                                                                   | Developers: advertiser fields                                                                                                                     | [dealers.md](./dealers.md)                           |
| Dealers: analytics, dealer tabs  | Built with dummy data (proposed calls)                                                                  | Developers: impersonation logs, recordings, programmatic switches                                                                                 | [dealers-admin-view.md](./dealers-admin-view.md)     |
| Locator                          | Dealer and Super Admin views built with dummy data                                                      | Developers: API                                                                                                                                   | [locator.md](./locator.md)                           |
| Advertisers                      | Dealer view built with dummy data                                                                       | Developers: API, ad-derived suggestion signals, profile image storage and Prospect requests                                                       | [advertisers.md](./advertisers.md)                   |
| Media Library                    | Library reverted; Assign To and AI Content Scan built with dummy data; Archive built, all roles         | Developers: scan call, ad reading, ownership and change review; archive and restore calls                                                         | [media-library.md](./media-library.md)               |
| App switcher                     | Built with dummy data (grid panel in the header; list and palette variants not checked)                 | Developers: registry API, shared login                                                                                                            | [app-switcher.md](./app-switcher.md)                 |
| Menus and access                 | Built                                                                                                   | Developers: confirm role rules                                                                                                                    | [navigation.md](./navigation.md)                     |
| Tags                             | Built with dummy data                                                                                   | Developers: API and dealer data limits                                                                                                            | [tags.md](./tags.md)                                 |
| Widgets                          | Built with dummy data (catalog, feed pages, wizard, playlist tab)                                       | Developers: API, logo upload, playlist widget row                                                                                                 | [widgets.md](./widgets.md)                           |
| Administrative Tools             | Built with dummy data                                                                                   | Developers: API and security review                                                                                                               | [administrative-tools.md](./administrative-tools.md) |
| Programmatic                     | Built with dummy data                                                                                   | Developers: API                                                                                                                                   | [programmatic.md](./programmatic.md)                 |
| Playlists: Add Slot, Push Status | Built on screen; slots not saved, push status is dummy data                                             | Developers: slot content type, push-status calls                                                                                                  | [playlists.md](./playlists.md)                       |
| Playlists: Content Schedule      | Field, New Schedule and Calendar tab built with dummy data (proposed calls)                             | Developers: saved-schedule API, `repeat` on content schedules                                                                                     | [playlists.md](./playlists.md)                       |
| Channel Manager: Collections     | Hero, grid, details panel, list views and Create Collection built; consistency and dark-mode fixes done | Developers: collection total running time, channel creator name, dealer remove and Playing Where scope, what a removed channel does to its blocks | [channels.md](./channels.md)                         |
| Channel Manager: Create Channel  | Preview step built with dummy data (proposed field)                                                     | Developers: uploader name on content list                                                                                                         | [create-channel.md](./create-channel.md)             |
| Templates                        | Built with dummy data (editor and single template reworked)                                             | Developers: hide-from-dealers call, opacity in zone colours                                                                                       | [templates.md](./templates.md)                       |
| Reports                          | Not started (placeholder page)                                                                          | Design                                                                                                                                            | [navigation.md](./navigation.md)                     |
| Content reports                  | Built with dummy data (proposed changes)                                                                | Developers: search, optional dates, new download                                                                                                  | [content-reports.md](./content-reports.md)           |
| Hosts                            | List, details and Create Host follow the design; Advertisers tab and demo screens dummy data            | Developers: host advertisers call, dealer playlists call, license-optional rule                                                                   | [hosts.md](./hosts.md)                               |
| Users                            | List, detail and Create User follow the design (proposed sessions, activity, disable calls)             | Developers: sessions, activity, account status, middle name, Dealer Admin dealers                                                                 | [users.md](./users.md)                               |
| Licenses and Single License      | Built with dummy data                                                                                   | Developers: template calls, owner and host filters, license statuses, reboot-time storage                                                         | [licenses.md](./licenses.md)                         |
| Installations                    | Built with dummy data (calendar, day panel, list, progress, reschedule, upcoming chips)                 | Developers: API, progress field, status rule                                                                                                      | [installations.md](./installations.md)               |

Other existing pages have not been compared with the new design yet.

## Shared reply format (used by every proposed call)

```json
{
    "data": {},
    "meta": {
        "timestamp": "2026-01-15T09:00:00.000Z",
        "statusCode": 200,
        "pagination": {
            "totalCount": 1,
            "page": 1,
            "limit": 1,
            "totalPages": 1,
            "hasNextPage": false,
            "hasPreviousPage": false
        }
    }
}
```

`data` is an object for one record and an array for lists. The types are `ApiSingleResponse<T>`
and `ApiGetAllResponse<T>` in `src/app/core/services/interfaces/pagination.interface.ts`. In the
handoffs, "Reply" means what is inside `data`.

## Proposed errors (all new calls)

Not built in the dummy data, which always succeeds. The screens show one general message when a
call fails.

| Status | When                                    |
| ------ | --------------------------------------- |
| 400    | A field breaks a rule                   |
| 401    | Not signed in                           |
| 403    | Signed in, but the role may not do this |
| 404    | The record does not exist               |
| 409    | A unique value is already taken         |
