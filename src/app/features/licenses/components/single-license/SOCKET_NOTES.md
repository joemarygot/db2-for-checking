# Socket Integration — Single License Page

How `SingleLicenseComponent` talked to the WebSocket service. Reference for re-implementation after the component is deleted.

## Where the socket lives

- Service: `src/app/core/services/socket/socket.service.ts`
- Interface + actions: `src/app/core/services/socket/socket.interface.ts`
- Connection URL: `environment.wsUrl` (swapped per build config via Angular `fileReplacements`)

## What the page used the socket for

Two fire-and-forget commands triggered from an actions popover:

| User action | Socket method | `SocketActions` enum |
|-------------|---------------|----------------------|
| Reboot Devices | `sendRaspiReboot(licenseId)` | `RASPI_REBOOT` (`raspi-reboot`) |
| Push Updates | `sendRaspiContentsUpdate(licenseId)` | `RASPI_CONTENTS_UPDATE` (`raspi-contents-update`) |

Both take the license UUID. No response is awaited — the WS gateway looks up the Raspberry Pi connection by `licenseId` and forwards the command.

## DI + import

```ts
import { SocketService } from '@core/services/socket/socket.service';

export class SingleLicenseComponent {
    private socketService = inject(SocketService);
    public licenseId = signal<string>('');
}
```

`licenseId` was set from `ActivatedRoute.snapshot.params['id']` in `ngOnInit`.

## Confirmation flow (the actual call site)

The popover never called the socket directly. Clicks set a `pendingAction` signal which opened a confirmation modal. The socket fired only on confirm.

```ts
public pendingAction = signal<'reboot' | 'push-updates' | null>(null);
public completedAction = signal<'reboot' | 'push-updates' | null>(null);

public onActionClick(action: string): void {
    switch (action) {
        case 'Reboot Devices':   this.pendingAction.set('reboot'); break;
        case 'Push Updates':     this.pendingAction.set('push-updates'); break;
    }
}

public onConfirmAction(): void {
    const action = this.pendingAction();
    const id = this.licenseId();
    if (!action || !id) return;

    switch (action) {
        case 'reboot':        this.socketService.sendRaspiReboot(id); break;
        case 'push-updates':  this.socketService.sendRaspiContentsUpdate(id); break;
    }

    this.pendingAction.set(null);
    this.completedAction.set(action);   // opens the success modal
}
```

Two `<app-confirmation-modal>` instances were bound to `pendingAction()` and `completedAction()`. Titles/messages were computed signals (`actionModalTitle`, `actionModalMessage`, `actionSuccessTitle`, `actionSuccessMessage`) that switched on the action.

## What the service does for you

- **Auto-connect**: every public sender calls `queueOrSend(message)`. If the socket isn't open it queues the message and calls `this.connect()`. You never call `connect()` manually from a page.
- **Queue + flush**: queued messages drain in `socket.onopen` via `flushMessageQueue()`. Safe to fire before the WS is ready.
- **Reconnect**: exponential backoff up to `MAX_RECONNECT_ATTEMPTS = 5`. Not retriggered on manual `disconnect()` (close code 1000).
- **SSR-safe**: `connect()` no-ops outside the browser (`isPlatformBrowser` check).
- **No-op guards**: every public sender returns early on falsy id/serialKey.

## Other senders available (not used on this page)

- `sendRaspiConnect(licenseId, serialKey)` — Pi registers itself with the gateway.
- `sendVideoConversionUuid(uuid)` — track a video transcode; updates `pendingConversions$`.
- `sendViewPageAction(page)` — page-view ping.

## Streams to subscribe to (if you need feedback later)

The reboot/push-updates flow above is one-way. If you need to react to gateway events:

```ts
this.socketService.connectionState$        // 'disconnected' | 'connecting' | 'connected' | 'error'
this.socketService.conversionComplete$     // { uuid, success, timestamp } per finished item
this.socketService.pendingConversions$     // Set<string> of in-flight uuids
```

`handleMessage` parses every incoming frame, looks for any of `Success / success / IsConverted / isConverted / status === 'completed'`, pulls the id out of `uuid / ContentId / contentId / id`, removes it from `pendingConversions`, and pushes to `conversionComplete$`. There is no per-action ack today — if reboot/push need confirmation, add a new action + response shape to `VideoConversionResponse` and a branch in `handleMessage`.

## Minimum re-implementation checklist

To wire the same buttons on another page:

1. `inject(SocketService)` and have the `licenseId` (UUID) handy.
2. Decide if you want a confirmation modal (recommended — these commands hit real hardware) or fire on click.
3. Call `sendRaspiReboot(id)` / `sendRaspiContentsUpdate(id)` in the confirm handler.
4. Optionally subscribe to `connectionState$` to disable the buttons while `'disconnected' | 'error'`.
5. No teardown needed — `SocketService` is `providedIn: 'root'` and cleans up in its own `ngOnDestroy`.

## Backend contract (what gets sent)

```json
{ "action": "raspi-reboot",           "licenseId": "<uuid>" }
{ "action": "raspi-contents-update",  "licenseId": "<uuid>" }
{ "action": "raspi-connect",          "licenseId": "<uuid>", "serialKey": "<serial>" }
```

The WS gateway maps `licenseId` → stored `connectionId` (set when the Pi sent `raspi-connect`) and forwards the command to that device.
