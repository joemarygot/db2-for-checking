# Advertiser module conversation handoff

Updated: 2026-12-02

This document transfers the ongoing advertiser-module design and implementation work to another
LLM. The repository is the source of truth if this summary and the code differ.

## 1. User goal and working preferences

The user is iteratively improving the advertiser module, primarily the Dealer and Dealer Admin
experience at `/advertisers` and `/advertisers/:id`.

Priorities:

- Keep Advertisers visually and behaviorally consistent with Hosts and other app modules.
- Use shared controls, default red tabs, shared table actions, shared KPI cards and existing icons.
- Use precise dealer-facing wording. Advertisers are the dealer's customers, so do not call an
  advertiser's ads "your ads".
- Do not imply real-time playback. Ads are playlist items and play only when their turn is reached.
- Clearly distinguish UI-only mock behavior, proposed API contracts and real functionality.
- Do not commit or push unless explicitly requested.
- Preserve unrelated changes in the dirty worktree.

## 2. Repository and branch state

- Repository: `ncompasstv-dashboard`
- Current branch: `feature/ui-dashboard-redesign`
- Current HEAD: `692eb7e0 Merge pull request #147 from NTV360/feature/UXUI-35-add-slot`
- `releaseV2.0` and `origin/releaseV2.0` currently point to the same commit.
- The latest `releaseV2.0` changes were fast-forwarded into the current branch on 2026-12-02.
- A safety stash remains: `stash@{0}: codex-pre-releaseV2.0-merge-2026-12-02`.
- The worktree contains many modified and untracked files from this and other UI work. Never reset,
  clean, commit or delete broadly.

## 3. Project rules

Read `AGENTS.md` before editing. Important points:

- Angular 22, standalone components, zoneless, signals and `@if`/`@for` control flow.
- UI-only application. `/api/*` requests are answered by in-memory mocks in
  `src/app/core/mocks/`; reload resets mock changes.
- Use `@ntv360/component-pantry` and shared `app-*` components.
- SCSS uses BEM and Tailwind `@apply`; do not add hardcoded colors.
- No comments in edited HTML or SCSS. No `console.*` or `Logger`.
- Add `data-testid` to meaningful containers.
- TypeScript uses explicit return types, dense JSDoc and import-section comments.
- New request/reply shapes need named interfaces. Unagreed endpoints or fields are **Proposed**.
- Every UI/data change must update `docs/ui-ux/handoffs/advertisers.md`, and media upload changes
  must also update `docs/ui-ux/handoffs/media-library.md`.
- Use `apply_patch` for edits.
- Validate templates with `npm run build`; `tsc --noEmit` alone does not check Angular templates.

## 4. Main file map

`A` below means `src/app/features/advertisers`.

| Area                           | Path                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| Dealer advertiser list         | `A/components/dealer-advertisers/`                                                     |
| Dealer advertiser profile      | `A/components/dealer-advertiser-profile/`                                              |
| Delivery tab                   | `A/components/dealer-advertiser-profile/tabs/advertiser-delivery/`                     |
| Content tab                    | `A/components/dealer-advertiser-profile/tabs/advertiser-content/`                      |
| Suggestions and History tabs   | `A/components/dealer-advertiser-profile/dealer-advertiser-profile.component.*`         |
| Manual create/modify modal     | `A/components/advertiser-form-modal/`                                                  |
| Create method choice           | `A/components/advertiser-create-choice-modal/`                                         |
| Prospect request modal         | `A/components/prospect-request-modal/`                                                 |
| List/profile constants         | `A/constants/`                                                                         |
| Advertiser UI types            | `A/interfaces/`                                                                        |
| Advertiser utilities/tests     | `A/utils/`                                                                             |
| Advertiser API types/service   | `src/app/core/services/advertisers/`                                                   |
| Advertiser mock/profile routes | `src/app/core/mocks/advertisers.mock.ts`, `people.mock.ts`                             |
| Ad-reading types/mock          | `src/app/core/services/media-ownership/`, `src/app/core/mocks/media-ownership.mock.ts` |
| Dealer upload                  | `src/app/features/media-library/components/dealer-media-upload/`                       |
| Developer handoffs             | `docs/ui-ux/handoffs/advertisers.md`, `media-library.md`                               |

## 5. Completed advertiser-list behavior

- Clicking an advertiser name opens `/advertisers/:id` in a new browser tab.
- Page title is `Advertisers`.
- Shared-style KPI cards:
    - Total Advertisers with Last Week and This Week.
    - Suggestions with missing-detail counts.
    - Advertisers Not Playing, defined as advertisers with at least one affected host.
- Ending Soon KPI was removed. The Ending Soon table filter remains.
- Renewal End Date column was removed.
- Table refresh clears search, filters and sort and reloads the list.
- Sorting is implemented in the page because the shared table does not sort by itself.
- Filter behavior matches Hosts: selected count, removable chips and Clear All.
- Row actions are three shared-table icons with no ellipsis: Request Prospect Analysis, Edit and
  Delete.
- Prospect Analysis is requested from the company's marketing team; dealers do not run the tool.
- The request action is shown only when the dealer has the service and is disabled after requesting.
- Request Ad and Ask NTV360 for Help concepts were removed.
- Create Advertiser Profile now uses the same XL shared action-button treatment as other pages.

## 6. Completed single-profile behavior

- Breadcrumbs use the icon separator rather than literal `>` text.
- Tabs retain the app's default red style.
- Header status shows green `Playing at N of N locations`, red `Not playing at N of M locations`,
  or `No ads playing` when no hosts are scheduled.
- Removed `since Wed`, playlist-removal timestamps and missed-play counts.
- `Revert changes` replaces `This is wrong`. Confirmation restores the previous phone, adds a
  `Reverted by you` History row and opens History.
- Request Ad and Ask NTV360 for Help were removed.
- Prospect actions request marketing analysis instead of launching the analyzer.
- History, advertiser list, host delivery and content delivery sorting are handled in browser code.
- Social Media Links saved by Create or Modify appear under the profile contact row as clickable
  platform chips and open in a new tab. The chips sit right-aligned beneath the profile action
  buttons and wrap with that action area on narrower layouts.

## 7. Delivery and Content tabs

Delivery is a reporting view for how many advertiser plays were scheduled and delivered.

- KPI order: Plays this month/Plays, Plays Trend, Hosts.
- The redundant Screens KPI was moved to Content.
- Plays Trend compares the selected period with a matching previous period:
    - Month-to-date compares the same elapsed point of the previous month.
    - Custom ranges compare the immediately preceding equal-length range.
    - This avoids misleading every-first-day-of-the-month negative trends.
- Hosts means where the advertiser's ads are playing, split Playing/Not playing.
- Content owns the Screens KPI because it reports screens scheduled to show the advertiser's ads.
- Delivery has Host and Content chips beside the shared table title.
- Table titles are `Plays by host` and `Plays by content`; no month text is appended.
- Toolbar includes Filter by, the standard pantry date-range picker, search and Export.
- The redundant month dropdown was removed.
- Date selection cannot end after today.
- The shared table has no title content slot, so `placeChips()` moves the chips beside
  `.table-title` after rendering. If shared table markup changes, inspect this workaround.

## 8. Suggestions functionality

Current list behavior:

- Suggestions are computed in the browser from advertiser profile data.
- Missing website and missing social media are separate suggestion tags.
- One advertiser can have both tags.
- Google Business Profile does not produce a missing-data tag because ordinary image/video ads
  cannot reliably identify a GBP listing.
- Additional tags are Missing address, Uneven host delivery, No active content and Content may be
  stale. The stale threshold is 90 days and applies only while content is active.
- Renewal is not a suggestion.

Current profile behavior:

- A Prospect suggestion appears when a website or social-media detail is missing.
- Its signal checklist includes Website, Google Business Profile, SEO and Social Media.
- GBP and SEO read `Not analyzed` until marketing runs Prospect Analysis.
- Host suggestions remain separate and use dummy compatibility/distance logic.
- Missing address, uneven host delivery, no active content and stale content each have a separate
  profile suggestion card.

Relevant files:

- `A/utils/dealer-advertisers.util.ts`
- `A/utils/dealer-advertisers.util.spec.ts`
- `A/interfaces/dealer-advertisers.interfaces.ts`
- `A/components/dealer-advertisers/dealer-advertisers.component.*`
- `A/components/dealer-advertiser-profile/dealer-advertiser-profile.component.ts`

## 9. Suggestions mock population

`src/app/core/mocks/advertisers.mock.ts` now intentionally varies advertiser details:

- Some advertisers have websites and some do not.
- Some have no social links; others have combinations of Instagram, Facebook, TikTok, LinkedIn
  and YouTube.
- Email and coordinates are also populated with made-up values.
- Large media libraries remain seeded at 100, 75, 50, 35, 20 and 10 files.
- Advertisers remain distributed across 2–12 different hosts.
- All values are fake and exist only to exercise UI states.

## 10. Manual Create/Modify Advertiser modal

The modal in `A/components/advertiser-form-modal/` was rebuilt from the supplied sketch.

Sections and behavior:

- Heading: `Advertisers Information` for create, `Modify Advertiser` for edit.
- Profile image picker with 5 MB image validation. The current mock stores a data URL; no real file
  upload exists.
- Business details: required Advertiser Name and Category; General Category is derived.
- Location: address, city, state, zipcode, derived region, latitude and longitude.
- Contact & online: email, phone, website and up to five social-media links.
- Social links can be added, edited and removed inline; duplicates and invalid addresses are
  rejected.
- Email, website, zipcode and coordinate ranges are validated.
- GBP is deliberately absent from manual entry and must come from Prospect Analysis.
- Create and edit both send all collected values. Latitude/longitude strings are converted to
  numbers by the parent components.
- The modal follows the Single Dealer Modify modal's overflow pattern: it has an automatic content
  height, an unclipped body and a scrollable backdrop instead of a fixed `90vh` inner viewport.
- The location layout uses a four-column wide-screen grid: City and Region span two columns, while
  State, Zipcode, Latitude and Longitude use one column each. "From state" is beside Region's label.
- All manual-form labels use one 14px semibold, 20px-line-height treatment across pantry inputs,
  dropdowns and validation wrappers so adjacent fields align vertically.
- Category and State dropdowns have no intrinsic minimum width and cannot overflow into adjacent
  grid fields.

Proposed advertiser fields now include `email`, `logoUrl`, `latitude` and `longitude`, in addition
to existing website/phone/social fields.

## 11. Ad-reading and automatic profile updates

Ad reading is still simulated and its API is Proposed.

- `ApiAdReading` now includes email, address and multiple social links, each with confidence.
- `ApiAdReadingProfile` mirrors those profile values.
- Sample ad results contain varied email, address and social links.
- When a matched ad is approved, non-empty detected phone, email, website, address, city, state and
  social links are merged into the advertiser.
- Missing values in a new ad do not erase existing advertiser data.
- Create-from-ad sends the detected email/address/social links.
- GBP is never inferred from ad content.
- Phone changes retain the existing Revert changes path. Other profile changes currently have no
  dedicated review/revert history; this is documented as an open developer question.

## 12. Proposed API/data notes

Important proposed fields/endpoints include:

- `ApiAdvertiser.hasProspectAnalyzer`
- `ApiAdvertiser.prospectRequestedAt`
- `ApiAdvertiser.email`, `logoUrl`, `latitude`, `longitude`
- `ApiAdvertiserProfile.previousPeriodPlays`
- `ApiAdvertiserProfile.lastAdReadAt`
- content `plays` and `scheduled`
- `POST /api/advertisers/:id/prospect-requests`
- `POST /api/content-ownership/read`

See the handoff documents for full request/reply shapes and UI rules. Do not describe these as
backend-complete.

## 13. Validation status at handoff

Latest checks after Suggestions, manual form and ad-reading changes:

- `npx tsc --noEmit -p tsconfig.app.json`: passed.
- `npx tsc --noEmit -p tsconfig.spec.json`: passed.
- `npm run build`: passed on 2026-12-02.
- Focused Suggestions unit test compiled but did not run because the configured Playwright Chromium
  executable is not installed on this machine.
- Visual browser verification of the newest modal was attempted but Windows computer-use access to
  Microsoft Edge was not approved. Treat the newest modal as build-verified, not visually verified.

## 14. Latest touched documentation

The UI-handoff workflow was used. These files describe the current design and Proposed contracts:

- `docs/ui-ux/handoffs/advertisers.md`
- `docs/ui-ux/handoffs/media-library.md`
- `docs/ui-ux/handoffs/README.md`

## 15. Known caveats and possible follow-ups

Do not change these without a new user request:

1. The profile header still uses an ellipsis menu.
2. Some older labels outside the redesigned delivery area still use `Locations` instead of `Hosts`.
3. Dark-theme filter-panel group labels may be hard to read.
4. Other detected profile changes do not yet have the same review/history behavior as phone.
5. The profile image is a browser data URL, not a real upload.
6. Latest GBP report and Proposal Builder are not connected.
7. The Media Library still contains two competing upload designs; one must be selected before release.
8. Delivery Export was not manually exercised in this conversation.

The Single Dealer Modify modal has a scoped label override so all input, autocomplete, read-only
and custom field labels use the same muted color and 14px bold typography.

## 16. Safe continuation checklist

1. Read `AGENTS.md` and the relevant handoff before editing.
2. Run `git status --short`; preserve unrelated modifications and untracked files.
3. Do not pop or drop `stash@{0}` unless the user explicitly asks.
4. Make narrow edits with `apply_patch`.
5. Run Prettier only on touched files.
6. Run app and spec TypeScript checks, focused tests where possible, and `npm run build`.
7. Update the matching handoff in the same change.
8. Do not commit or push unless explicitly requested.
