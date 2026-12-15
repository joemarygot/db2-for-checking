/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Local Imports */
import { ApiDeviceControlResponse, DeviceControlTriggerResult } from './device-control.interface';

/**
 * Triggers PulseCore device actions (reboot, updateContent, etc). The response only confirms
 * dispatch — the real outcome streams in later over {@link PlayerEventsSocketService}, matched
 * by the returned `ack.reqId`.
 */
@Injectable({ providedIn: 'root' })
export class DeviceControlService {
    /** Injected HTTP client for API calls */
    private readonly http = inject(HttpClient);

    /** Base endpoint for device-control routes, routed through the BFF proxy */
    private readonly _baseEndpoint: string = '/api/device-control';

    /**
     * @public
     * @description Sends a device action to one or more licenses.
     * @param eventKey - Action to trigger, e.g. `updateContent`
     * @param licenseIds - Target license UUIDs
     * @param params - Action-specific parameters (e.g. `{ forceFull: false }` for `updateContent`)
     * @returns Observable emitting the dispatch ack (absent if nothing was dispatched) and the
     * licenses skipped
     */
    public trigger(
        eventKey: string,
        licenseIds: string[],
        params: Record<string, unknown> = {},
    ): Observable<DeviceControlTriggerResult> {
        return this.http
            .post<ApiDeviceControlResponse>(this._baseEndpoint, { eventKey, licenseIds, params })
            .pipe(map((res) => res.data));
    }
}
