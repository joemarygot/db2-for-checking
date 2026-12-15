# Dealer Dashboard handoff

**Status:** Built with dummy data. Every call is **Proposed**
**Design source:** Shared design canvas, "Dealer · Dashboard" artboard (1920 x 1080)

## Screens and files

| Screen           | Address               | Component                                                |
| ---------------- | --------------------- | -------------------------------------------------------- |
| Dealer Dashboard | `/dashboard`          | `src/app/features/dashboard/components/dealer-overview/` |
| Network Growth   | part of the dashboard | `dealer-overview/components/dealer-network-chart/`       |
| Ad plays         | part of the dashboard | `dealer-overview/components/dealer-ad-plays/`            |
| Attention panels | pop-ups               | `dealer-overview/` (offline, unused content, disabled)   |

Helpers: `dealer-overview/utils/ad-plays.util.ts`, plus the Admin Dashboard's
`utils/growth-chart.util.ts` and `utils/pi-gauge.util.ts`.

## Who can open it

| Role         | Access                   |
| ------------ | ------------------------ |
| Super Admin  | Sees the Admin Dashboard |
| Dealer Admin | Yes                      |
| Dealer       | Yes                      |

Chosen inside the page by `AuthService.isDealerScoped()`.

## Calls

| State    | Method and address                                        | Request type                | Reply type               | Used for                |
| -------- | --------------------------------------------------------- | --------------------------- | ------------------------ | ----------------------- |
| Proposed | `GET /api/dashboard/dealer`                               | —                           | `ApiDealerDashboard`     | Cards, issues, licenses |
| Proposed | `GET /api/dashboard/dealer/network-growth?year&month`     | `DealerNetworkGrowthParams` | `ApiDealerNetworkGrowth` | Network Growth          |
| Proposed | `GET /api/dashboard/dealer/ad-plays?from&to`              | `DealerAdPlaysParams`       | `ApiDealerAdPlays`       | Ad plays                |
| Proposed | `POST /api/dashboard/dealer/offline-hosts/:id/restart`    | —                           | `ApiDealerRestartResult` | Restart                 |
| Proposed | `POST /api/dashboard/dealer/offline-hosts/:id/support`    | —                           | —                        | Contact support         |
| Proposed | `POST /api/dashboard/dealer/unused-content/:id/playlist`  | —                           | —                        | Add to playlist         |
| Proposed | `POST /api/dashboard/dealer/disabled-licenses/:id/enable` | —                           | —                        | Turn on                 |

Interfaces: `src/app/core/services/dashboard/dealer-dashboard.interfaces.ts`.
Service: `dealer-dashboard.service.ts`. Nothing is cached.

### Example: `GET /api/dashboard/dealer` (inside `data`, shortened)

```json
{
    "summary": {
        "screens": { "online": 74, "offline": 6, "pending": 2 },
        "hosts": { "total": 43, "lastMonth": 39 },
        "advertisers": { "total": 52, "lastMonth": 49 }
    },
    "licensesUpdatedAt": "2026-01-15T09:00:00.000Z",
    "offlineHosts": [
        {
            "hostLocationId": "sample-host",
            "hostName": "Sample Dental",
            "offlineHours": 31,
            "licenses": [{ "licenseId": "NTV-0012", "label": "NTV-0012" }]
        }
    ],
    "unusedContent": { "total": 64, "items": [{ "contentId": "c1", "title": "Promo.mp4" }] },
    "disabledLicenses": [{ "licenseId": "NTV-0140", "label": "NTV-0140" }]
}
```

`insights` and `content` follow `ApiDealerInsights` and `ApiDealerContentStatus`.

## Behaviour

- Summary cards: Screens playing shows online / (online + offline + pending).
- Network Growth: month, year, and line or bar. A month shows weekly points. The current year starts
  with December of the year before.
- Needs your attention: a row is hidden when its count is zero; with none, "All clear".
- Restart shows "Restarting…", then reloads on success. On failure the host offers "Try again" and
  "Contact support".
- Ad plays: periods are This week (last 7 days), Last week, This month, Last 30 days, or a picked
  range. "Biggest drops" lists the five largest falls. A bar opens `/advertisers`.
- Installations opens `/installations`, Market Trend opens `/advertisers`, Reports says it isn't
  available.

## Differences from the design

| Design                            | Built                                                            |
| --------------------------------- | ---------------------------------------------------------------- |
| Fixed date, November 10, 2026     | Today's date                                                     |
| Chart legend and filters on a row | They wrap under the title below about 1600px                     |
| Prototype's own selects and tabs  | The app's `ntv-dropdown`, `ntv-tabs` and `ntv-date-range-picker` |
| Buttons open filtered lists       | Links open the list without a filter applied                     |

## Dummy data only

Every number and name on the page. Ad play figures depend only on how long the period is, so two
periods of the same length show the same totals. The counts do **not** match the other pages' dummy data (for
example the Hosts list and `/api/licenses`).

## Not built and not tested

- Reports page.
- Unit tests were not run: the test browser is not installed. There are no new tests for this page.
- Checked in the browser as Dealer and Dealer Admin, light and dark: cards, bar and weekly chart,
  Last week, Biggest drops, restart (success and failure), add to playlist and turn on. Narrow
  windows, the loading error state, custom date range and year change were not checked.
- In the dark theme the text of the shared dropdowns is dim.

## Questions for developers

1. Can screen and host totals come from the existing `/api/licenses` and `/api/hosts/stats` calls?
2. Is one reply right for the dashboard, or one call per card?
3. Which systems restart a player and receive the support request?
4. How are "unused content", "disabled license", the insight cards and "play time" defined?
