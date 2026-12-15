# Admin Dashboard handoff

**Status:** Built with dummy data, using the app's existing calls plus one **Proposed** field
**Design source:** Shared design canvas, "Admin Dashboard" artboard (1920 x 1080), which updates the
design repo's "Dashboard V2 – Overview"

## Screens and files

| Screen             | Address               | Component                        |
| ------------------ | --------------------- | -------------------------------- |
| Admin Dashboard    | `/dashboard`          | `src/app/features/dashboard/`    |
| Growth chart (new) | part of the dashboard | `components/admin-growth-chart/` |

Helpers: `utils/growth-chart.util.ts` (axis step and smooth line), `utils/pi-gauge.util.ts`
(gauge arcs) and `utils/chart-scale.util.ts` (number axis and percentages).

## Who can open it

Every signed-in role opens `/dashboard`. Roles that are not dealer-scoped see this Admin view;
Dealer and Dealer Admin see the [Dealer Dashboard](./dealer-dashboard.md).

## Layout

| Window width       | Layout                                                          |
| ------------------ | --------------------------------------------------------------- |
| Above 1400px       | Four equal columns. The chart spans three                       |
| 641px to 1400px    | Two columns. The chart and Recent Activity each take a full row |
| 640px and narrower | One column                                                      |

Above 1400px, Recent Activity and Top Dealers sit in the fourth column, as wide as the Total
Licenses card.

In a narrow Raspberry Pi card (300px of content or less) the tiles move under the gauge.

## Calls

All addresses are **Existing**. No new endpoint was added.

| Method and address                         | Reply type                | Used for                                    |
| ------------------------------------------ | ------------------------- | ------------------------------------------- |
| `GET /api/dashboard/global`                | `ApiDashboardGlobal`      | Summary cards, installations, users by role |
| `GET /api/dashboard/graph?type&year&month` | `ApiDashboardGraph`       | Growth chart                                |
| `GET /api/dashboard/raspi`                 | `ApiDashboardRaspi`       | Raspberry Pi gauge                          |
| `GET /api/dashboard/top-dealers`           | `ApiDashboardTopDealer[]` | Top Dealers                                 |
| `GET /api/activity-logs/feed?limit=12`     | `ApiActivityFeedPage`     | Recent Activity                             |

The component reads the global reply from a `data` wrapper, although `getGlobal()` is typed
without one. This was already so before the redesign; please confirm what the real API sends.

### Proposed field: installations per month

`ApiDashboardInstallation.monthly` is an optional list of `ApiDashboardInstallationMonth`, in
`src/app/core/services/dashboard/dashboard.interfaces.ts`. It sits inside `installations` in the
global reply. Example `installations` block:

```json
{
    "overall": 1198,
    "thisMonth": 34,
    "nextMonth": 21,
    "lastMonth": 47,
    "threeMonthsAgo": 39,
    "monthly": [
        { "month": "2025-10", "count": 39 },
        { "month": "2025-11", "count": 52 },
        { "month": "2025-12", "count": 47 },
        { "month": "2026-01", "count": 34 },
        { "month": "2026-02", "count": 21 }
    ]
}
```

| Field   | Required         | Notes                                                       |
| ------- | ---------------- | ----------------------------------------------------------- |
| `month` | Yes, in an entry | `YYYY-MM`. The screen reads three months back to next month |
| `count` | Yes, in an entry | Installations; for next month, the number scheduled         |

If a month is in `monthly`, its count wins. Otherwise last, current and next month come from the
existing fields, and the two older bars are left out. So the current backend shows three bars.

## Behaviour

- The page has no title bar under the top menu. The greeting and today's date are part of the page
  and scroll with it.
- Clicking a summary card switches the chart.
- Chart: month, year, and line or bar. Hovering shows both values.
- The "This Week" badge points up when this week is at least last week, otherwise down.
- Raspberry Pi: pointing at an arc or a tile (or tabbing to a tile) highlights it and shows its
  share in the middle. The tiles scroll when they do not fit.
- Installations: up to five bars in brand orange. Past months are pale, this month is solid and next
  month is dashed. Pointing at a bar shows the month and count. The big number is the overall total.
- Users by Role: bars are measured against a number axis that starts at zero and ends on a round
  number. Pointing at a row highlights it and shows the role, its share of all user accounts and the
  count. Shares do not add up to 100% when some accounts have none of the four roles listed.
- Top Dealers: the whole row opens the dealer's page. Without a dealer id the row does nothing.
- "See More" on Recent Activity opens `/activity-logs`.
- Only the area under the top menu scrolls. See [navigation.md](./navigation.md).

## Colours

The installation bars use the new token `brand.orange` (`#FD7902`) in `tailwind.config.js`, taken
from the design. The app also has `red_orange.main` (`#FF5900`).

The four KPI cards follow the same layout as the shared KPI card on every other page: 140px tall,
the total on the title row and a 28px bottom row. The bottom row matches the Dealer Dashboard:
"Last Week" is the number of records created last week in plain bold text, and "This Week" is a
green or red pill with this week minus last week and its sign (for example `+3` or `-2`), with no
arrow. Red is `#E73535` and green is `#3ADB30` in light and dark mode. The pill used to show the
number created this week with an arrow; it now shows the difference, so the number differs from
before. The totals and the API are unchanged.

## Differences from the design

| Design                             | Built                                      | Needed to match          |
| ---------------------------------- | ------------------------------------------ | ------------------------ |
| Red down arrow on some top dealers | Every row shows a green up-right arrow     | A trend value per dealer |
| "Dealers with the most licenses"   | "Dealers with the most active licenses"    | Wording decision         |
| "Welcome Admin!"                   | Existing greeting with role and first name | Product decision         |
| No "See More" on Recent Activity   | Button kept                                | Design decision          |

## Dummy data only

All counts, including the five months of installations.

## Not built and not tested

- The dashboard tests were updated (tests for removed cards and icons were deleted, and dealer ranks
  are now written without a dot) but have not been run: the test browser was not installed.
- Two older Top Dealers colour tests (`NTV-512 AC5.1b` and `AC5.2b`) expect the accent colour,
  while the styles and another test expect green. Decide which is correct.

## Questions for developers

1. Can the API give installations per month, as proposed above? What does `threeMonthsAgo` count?
2. Can top dealers include a trend, and the dealer id (without it the row does nothing)?
