# Dealer Impersonation — Implementation Tracker

> Working doc. Keep updated as steps land. When backend endpoints exist, follow the **Backend swap** section at the bottom to flip stubs to real HTTP calls.

**Branch:** `fix/dealers-page-updated`
**Last updated:** 2026-05-26
**Status:** Frontend-only (all backend calls stubbed). `npx tsc --noEmit` passes.

---

## How to test the flow locally

1. `npm start`
2. Log in as Super Admin / Admin.
3. Navigate to **Dealers** → click any dealer → opens the Single Dealer page.
4. Click the green **Impersonate** button in the dealer header.
5. Confirm modal opens. Tick the acknowledgement checkbox → click **Continue**.
6. Browser prompts for screen-share permission → choose the current tab → click **Share**.
7. Banner appears top-left: green pulsing dot + `HH : MM : SS` + red close button + **Impersonator Controls** pill. A red 4px border frames the viewport.
8. Click **Impersonator Controls** → dropdown shows dealer name + remaining time + **Exit Impersonation** button.
9. Click the red close button (or "Exit Impersonation") → confirmation modal → confirm → recording downloads as `impersonation-<sessionId>.webm`.

### Testing the 5-min / 1-min warnings without waiting 25 minutes

Temporarily edit `src/app/core/services/impersonation/impersonation.service.ts`:

```ts
const IMPERSONATION_MAX_SECONDS = 30;         // was 1800
const IMPERSONATION_WARN_5MIN_AT = 20;        // was 300
const IMPERSONATION_WARN_1MIN_AT = 10;        // was 60
```

Then start a session — warning toasts fire at 20s and 10s remaining; auto-stop at 30s.

### Testing the beforeunload guard

While a session is active, press F5. Browser shows native "Leave site?" prompt. Confirming = recorder dies w/ the tab; canceling = session continues normally.

---

## Model

**Cosmetic impersonation.** Admin cookie never changes. Backend identity stays admin on every API call. Frontend renders dealer-style view via `ImpersonationStore` signal. All writes (license generate, etc.) are logged server-side as the admin user — exactly what the audit log needs.

```
Admin cookie:        NEVER changes
Backend identity:    always admin (writes attributed to admin)
Frontend rendering:  switches to "dealer view" via store signal
Data scoping:        pass dealerId as query param to admin APIs
Recording:           browser-side MediaRecorder, 30-min cap, .webm
Session log:         POST audit row on start/stop (currently stubbed)
```

---

## Done (frontend)

- [x] `IMPERSONATION_TRACKER.md` — this file
- [x] `core/services/impersonation/impersonation.store.ts` — signals + sessionStorage persistence
- [x] `core/services/impersonation/screen-recorder.util.ts` — MediaRecorder wrapper, current-tab capture, blob assembly
- [x] `core/services/impersonation/impersonation.service.ts` — orchestrates start/stop/timer/beforeunload + 5-min + 1-min warning toasts + 30-min cap
- [x] `shared/components/toast/*` — signal-driven toast queue + component
- [x] `shared/components/impersonation-banner/*` — floating top-left pill (red dot, timer, power) + Impersonator Controls pill + red viewport border
- [x] `core/services/dealer/dealer.service.ts` — added 4 stub methods (`startImpersonateSession`, `endImpersonateSession`, `uploadImpersonateRecording`, `getImpersonateSessions`)
- [x] `layout/main-layout/main-layout.component.html` — banner mounted, red border applied when active
- [x] `app.html` — toast component mounted at root
- [x] `features/dealers/components/single-dealer/single-dealer.component.ts` — wires `(confirm)` → `impersonationService.start(...)`, exposes `impersonateInfo` computed bound to `<app-impersonate-modal [dealer]>`, captures `currentDealerId` from route
- [x] `features/dealers/components/impersonate-modal/impersonate-modal.component.ts` — emits `ImpersonateDealerInfo` on confirm, adds optional `dealerId` field
- [x] `features/dealers/components/impersonate-modal/impersonate-modal.component.html` — fixed wiring bug: "Continue" button now calls `onConfirm()` (was incorrectly calling `onCancel()`); also disabled until checkbox is acknowledged
- [x] **View-swap chokepoint:** `core/services/auth/auth.service.ts` — `userTraits` is now a reactive `computed` that overlays `roleName: 'Dealer'` / `roleCode: 'dealer'` / `clientTypeName: 'dealer'` when an impersonation session is active. `getUserTraits<T>()` snapshot applies the same overlay. Identity fields (`userId`, `firstName`, `lastName`, `emailAddress`) are preserved so the navbar still shows the real admin and server-side writes stay attributable.
- [x] `core/services/impersonation/impersonation.service.ts` — after `start()` success → `router.navigateByUrl('/dashboard')`; after `stop()` success → `router.navigateByUrl('/dealers/{dealerId}')`. This guarantees route guards re-evaluate against the now-active overlay (so `/dealers`, `/users` start redirecting to `/dashboard`) and components mount/refresh into the dealer variant.
- [x] `features/dashboard/dashboard.component.ts` — `currentUserTraits` is now `computed(() => authService.userTraits())` instead of a snapshot signal so the dealer-variant dashboard renders the moment impersonation starts without remounting.

---

## Pending (post-backend / next iterations)

### A. Backend endpoint swap (one-line per call)

Replace each stub in `core/services/dealer/dealer.service.ts`:

| Stub method | Replace with |
|---|---|
| `startImpersonateSession(dealerId)` | `POST /api/dealers/{dealerId}/impersonate-sessions` → `{ sessionId }` |
| `endImpersonateSession(dealerId, sessionId, {endedAt, reason})` | `PATCH /api/dealers/{dealerId}/impersonate-sessions/{sessionId}` |
| `uploadImpersonateRecording(dealerId, sessionId, blob)` | `POST /api/dealers/{dealerId}/impersonate-recordings` multipart |
| `getImpersonateSessions(dealerId)` | `GET /api/dealers/{dealerId}/impersonate-sessions` |

Each stub has a `// TODO: replace with ...` comment marking the swap site. Grep for `TODO: replace with` inside that file.

### B. Wire real session log into single-dealer table

- `features/dealers/components/single-dealer/single-dealer.component.ts:277-280`
- Currently uses `SINGLE_DEALER_IMPERSONATE_LOG_TABLE_DATA` dummy
- After endpoint exists: subscribe to `dealerService.getImpersonateSessions(id)` in `ngOnInit`, set into `impersonateLogData`
- May also need to update `SINGLE_DEALER_IMPERSONATE_LOG_TABLE_COLUMNS` if backend shape differs

### C. Dealer-scoped DATA (separate from view swap — view swap is DONE)

> **View swap is now live.** Every role-gated UI element (navbar item filtering, dashboard admin-vs-dealer split, `isDealer()` in licenses, both route guards) flips to dealer mode automatically because `AuthService.userTraits()` overlays the role fields. The dashboard variant component changes from admin to dealer on the spot.
>
> **Data scoping is still a gap.** The dealer-variant pages still fetch with the admin's cookie + admin's `organizationId`. So while the dashboard *renders* the dealer template, the numbers shown are the admin's organization-scoped numbers, not the impersonated dealer's. The licenses page similarly returns the admin scope.

To close the data gap (per page that should show dealer-only data):

- `features/dashboard/dashboard.component.ts` — wherever `currentUserTraits().data.organizationId` (or similar) is passed as a filter, prefer the impersonated dealer's id when active. Inject `ImpersonationStore` and consult `context()`.
- `features/licenses/licenses.component.ts` — same pattern in the dealer-mode branch.
- `features/hosts/`, `features/advertisers/` — same.

A clean pattern is a helper `effectiveDealerScope()` that returns `impersonationStore.context()?.dealerId ?? traits.organizationId` so each call site is a one-liner.

### D. Form locks during impersonation

When admin generates a license / creates a host / etc. while impersonating, the `dealerId` field must:

- be pre-filled w/ `impersonationStore.context().dealerId`
- be **disabled / locked** so admin cannot accidentally create the entity for the wrong dealer
- find every Create modal: license, host, advertiser, etc. — add a check for `impersonationStore.isActive()`

### E. Sensitive screens block

Some screens should be **blocked** while impersonating (route guards):

- Password change / account settings
- Billing / payment methods
- Profile editing of the dealer

Add `impersonationGuard` (new file: `core/guards/impersonation/impersonation.guard.ts`) returning false for blocked routes when active. Toast: `"This action is disabled while impersonating"`.

### F. Recording chunk uploads (resilience)

Current implementation uploads the full blob only at stop. If admin closes tab via beforeunload prompt → all data lost. Improvement:

- `screen-recorder.util.ts`: change `recorder.start()` → `recorder.start(30_000)` to emit chunks every 30s
- New stub method: `uploadImpersonateRecordingChunk(dealerId, sessionId, chunkIndex, blob)`
- On `ondataavailable`: push chunk to upload queue (IndexedDB-backed for resilience)
- On `onstop`: ensure final chunk uploaded
- Worst-case loss = 30s instead of full session

### G. Recording playback in log table

Once `uploadImpersonateRecording` returns a real `url`, add a "View Recording" action column to the impersonate log table:

- `features/dealers/constants/dummyData.constants.ts:121-128` — add `recordingUrl` column
- On click → open in modal w/ `<video controls>`

### H. Concurrent impersonation handling

Currently if admin opens dealer page in two tabs and impersonates both, both will think they're active. `sessionStorage` is per-tab so they don't conflict — but the recording behavior is undefined. Decision needed:

- Block second impersonation w/ toast?
- Or allow both, two separate sessions?

### I. Tests

- `impersonation.store.spec.ts`
- `impersonation.service.spec.ts`
- `impersonation-banner.component.spec.ts`
- `toast.component.spec.ts`
- Update `single-dealer.component.spec.ts` to cover button click → modal → service.start

### J. `data-testid` injection

After all HTML lands, run:

```sh
npm run inject:testid
```

To auto-inject `data-testid` attributes per project convention.

---

## Backend swap (when endpoints arrive)

1. Get endpoint contracts from backend team. Confirm shapes match the **A. Backend endpoint swap** table above.
2. Open `src/app/core/services/dealer/dealer.service.ts`.
3. Grep for `TODO: replace with` inside that file — each stub has a marker.
4. Replace each `return of(...)` body with the real `this._http.{post|patch|get}(...)` call.
5. Keep the existing `tap(() => Logger.info(...))` for parity w/ project logging convention.
6. Cache invalidation: `endImpersonateSession` and `uploadImpersonateRecording` should clear the `getImpersonateSessions` cache for that dealer.
7. Test by hitting Impersonate → confirm modal → confirm. Banner should appear, recording starts, timer ticks. Stop → recording uploads → audit row appears in dealer log table.

---

## Configurables / magic numbers

| Constant | File | Purpose |
|---|---|---|
| `IMPERSONATION_MAX_SECONDS = 1800` | `impersonation.service.ts` | 30-min hard cap |
| `IMPERSONATION_WARN_5MIN_AT = 300` | `impersonation.service.ts` | trigger 5-min toast |
| `IMPERSONATION_WARN_1MIN_AT = 60` | `impersonation.service.ts` | trigger 1-min toast |
| `SESSION_STORAGE_KEY = 'ntv_impersonation'` | `impersonation.store.ts` | sessionStorage key |
| `RECORDING_MIME = 'video/webm;codecs=vp9'` | `screen-recorder.util.ts` | with vp8 fallback |

For local QA, temporarily set `IMPERSONATION_MAX_SECONDS = 30` and `IMPERSONATION_WARN_5MIN_AT = 10` to test warning + auto-stop flow w/o waiting 30 minutes.

---

## Known limitations

- **Refresh:** browser shows native beforeunload prompt (text not customizable). If user confirms leave → MediaRecorder dies, last chunk lost. Recording goes ahead and uploads what it has.
- **Screen share permission required:** if admin denies, impersonation aborts cleanly w/ toast.
- **Recording mime:** `video/webm;codecs=vp9` preferred, falls back to vp8. Safari may not support either (untested).
- **No view swap yet:** banner appears and recording runs, but underlying pages still render admin view. See **Pending C** above.
