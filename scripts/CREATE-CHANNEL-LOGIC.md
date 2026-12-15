# Create Channel — Logic Overview

Source: `create-channel.component.ts`

## 1. Purpose

Orchestrates the multi-step "Create Channel" flow: Channel Information → Select Content → Channel Preview, then submits the channel (with any pending content/thumbnail uploads) to the backend.

## 2. Step Model

- `steps` = `CHANNEL_STEPS` constant, `currentStep` signal (0-indexed).
- Step 0: Channel Information
- Step 1: Select Content
- Step 2: Channel Preview (submit happens here)

### Step Validity (`isStepValid`)

- **Step 0** valid when: `channelName`, `genre`, `description` are non-blank AND no invalid chars in name AND name isn't a duplicate AND duplicate-check isn't in progress AND description length < 80.
- **Step 1** valid when: at least one content id is selected.
- **Step 2**: always valid (preview only).

### Step Navigation

- `onStepClick`: going backward always allowed; going forward requires every step before the target to be valid (no skipping over invalid steps).
- `onNextStep`: advances only if current step valid; otherwise triggers validation UI (`markFormTouched()` on step 0, `validate()` on step 1).
- `onPreviousStep`: goes back one step; exits preview reorder mode if leaving step 2.
- `isNextLoading`: true while step 0 is checking channel-name duplication, or step 1's content list is loading — used to disable/spin the Next button.

## 3. State Source

All step data lives in `ChannelCreationStateService` (`stateService`), exposed via:
- `channelInfo` = `stateService.channelInformation` signal
- `selectContent` = `stateService.selectContent` signal

The component itself holds no form data — it reads/writes through the state service and delegates validation to child step components (`ChannelInformationComponent`, `SelectContentComponent`, `ChannelPreviewComponent`) via `viewChild`.

## 4. Submission Flow (`onSubmit`)

1. Re-validates steps 0 and 1 as a guard against stale state; aborts (and surfaces validation) if invalid.
2. Shows "Submitting" modal.
3. **Waits a mandatory 5 seconds** (fixed UX requirement, not network-bound).
4. Reads `selectContent` state to check for `pendingUploadFiles` or selected ids prefixed `pending-` (i.e., content still being uploaded/converted client-side).
5. **Branches:**
   - **Has pending uploads** → switch to background flow: hide submitting modal, show success modal immediately (`isStillUploading = true`), schedule redirect, and run `executeSubmissionInBackground()` without awaiting it (fire-and-forget so user can navigate away).
   - **No pending uploads** → `executeSubmission()` runs inline and awaits result before closing modals.

### 4a. Standard Submission (`executeSubmission`)

1. Uploads thumbnail to Filestack if needed (`uploadThumbnailIfNeeded`).
2. Updates state with resulting thumbnail URL.
3. Builds payload via `stateService.getSubmissionPayload()`.
4. Aborts if payload has zero contents (logs error).
5. Calls `channelService.createChannel(payload)`:
   - **Success**: hide submitting modal, revoke blob URLs, mark channel created, show success modal, schedule redirect.
   - **Error**: log, hide submitting modal, run `handleSubmissionError` (detects duplicate-name DB error and routes user back to step 0 with inline error).

### 4b. Background Submission (`executeSubmissionInBackground`)

Used when Step 2's content list still has client-side pending uploads at submit time. Lets user leave the page while upload/create continues.

1. **Snapshots** all needed data up front (deep-copied `channelInformation`, `selectedIds`, `cachedMediaItems`, `pendingUploadFiles`) — state service may reset live state after user navigates away, so background work must not depend on live signals.
2. Registers a background-upload task in state service (`startBackgroundUpload`) — drives a global "still uploading" progress indicator elsewhere in the app. Progress updates: 10% at start, up to 80% during per-file uploads, 90% before final create call, 100% on success.
3. Supports cancellation at every await point via `isCancelled()` check and `cancelSignal$` (an Observable used with `takeUntil`), so if user cancels the background job mid-flight, in-flight requests are dropped and the tracked upload entry removed.
4. **Per pending file**: `uploadAndCreateContent()` uploads to Filestack, creates a content record, and maps `tempId`/item id → real `contentId`.
5. Uploads thumbnail same as standard flow (best-effort — failure is logged, not fatal).
6. Builds final payload with `contentIdOverrides` (mapping temp/pending ids to real content ids) and the snapshotted info/content.
7. Validates: aborts if payload has no contents or any selected id starting with `pending-` never got resolved to a real content id (logs full diagnostic).
8. Calls `channelService.createChannel(payload)`:
   - **Success**: 100% progress, mark channel created, **reset all draft state** (safe now since payload was snapshotted before upload started), remove the background-upload tracker after a 3s delay (lets UI show completion briefly).
   - **Error**: log, remove tracker immediately.

## 5. Content Upload Pipeline (`uploadAndCreateContent`)

For each pending file (image or video):
1. Upload raw file to Filestack (`filestackService.uploadFile`), abortable via cancel signal.
2. Detect video by mime type or extension (`mp4`/`webm`/`mov`).
3. **For video**: resolve duration (from item metadata first, else probe via `getVideoDuration`) and source dimensions (`getVideoDimensions`) — needed *before* conversion so the converter can compute source bitrate (size/duration) and downscale dense 1080p sources to 720p (avoids playback stutter on Pi/VP8 target devices).
4. **For video with a Filestack handle**: kick off `convertVideos()` with source width/height/duration hints; result gives converted `uuid`/`filename`.
5. Resolve display name: prefer item's display name → metadata filename → raw file name (deferred/blob uploads often have UUID-like `File.name`, so the user-facing name must come from the item, not the blob).
6. Resolve extension: converted-file extension wins if present, else metadata filename, else raw file extension, else default (`webm` for video / `png` for image).
7. Resolve S3 URL from the Filestack key; for video, also derive a `.jpg` thumbnail URL from the same key.
8. Resolve target resolution label for video from source dimensions.
9. Build `createPayload` (title, owner, fileName, fileType, fileSize, url, thumbnail, flags, metadata JSON with Filestack handle/uuid/resolution, duration for video).
10. Call `channelLibraryService.createContent(payload)`, cancellable; extract and return `contentId` from response.

## 6. Thumbnail Upload Logic (`uploadThumbnailIfNeeded` / `requiresThumbnailUpload`)

- If there's a `pendingImageFile` (user picked a new image), upload it directly.
- Else, only upload if the current thumbnail URL is "local/temporary": starts with `blob:`, contains `localhost`, or is a known default-thumbnail URL.
  - Default thumbnail: fetched from `resolveChannelDefaultThumbnailUrl()`, converted to a `File`, then uploaded (so the backend always gets a real hosted URL, never an app-relative default).
  - Otherwise (already a real remote URL): no upload needed, returns `null`.

## 7. Success / Redirect

- On success, show success modal, `scheduleSuccessRedirect()` fires `onSuccessModalClose()` after `SUCCESS_REDIRECT_DELAY_MS` (1s).
- `onSuccessModalClose`: sets `allowNavigationAway = true` (bypasses unsaved-changes guard); if still uploading in background, just navigates without resetting state (background task owns cleanup); otherwise resets state then navigates.
- `navigateToChannelsContext`: if this tab was opened via `window.open` from another tab (`window.opener`), focus that tab and close this one (keeps background-upload toasts in one place); otherwise falls back to in-app `router.navigate(['/channels'])`.

## 8. Navigation Guards

- **`canDeactivate`** (route guard hook):
  - Allowed immediately if user already clicked Continue on success modal.
  - If submitting or still uploading in background: block with unsaved modal warning that reload will cancel channel creation; resolves a pending Promise based on user's choice.
  - Else if any form data entered (name/genre/description/selected content): block with generic "unsaved changes" modal.
  - Else allow.
- **`unloadNotification`** (browser `beforeunload`): same rules, using native browser confirm dialog instead of custom modal (skipped once `allowNavigationAway` is set).
- **`onUnsavedModalConfirm`**: resets state on confirm, resolves the pending deactivation promise either way.

## 9. Cleanup

- `ngOnInit`: resets to step 0; if a background upload is already in flight (e.g., user reopened the create page), preserves it while resetting the rest of the draft (`resetDraftOnlyPreserveBackgroundUpload`).
- `ngOnDestroy`: unsubscribes router listener, clears any pending success-redirect timeout.
- Router subscription in constructor resets to step 0 whenever `NavigationEnd` lands back on `/channels/create-channel` (supports reusing the same component instance across re-entries).
