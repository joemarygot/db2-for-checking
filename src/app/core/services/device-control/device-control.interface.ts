/** Body of `POST /api/device-control` */
export interface DeviceControlTriggerPayload {
    eventKey: string;
    licenseIds: string[];
    params?: Record<string, unknown>;
}

/** PulseCore's dispatch ack; its `reqId` is echoed as `metadata.reqId` on every player event */
export interface DeviceControlAck {
    reqId: string;
    message: string;
}

/** A license the API refused to dispatch to (e.g. not an AirWave device), with the reason */
export interface DeviceControlSkippedLicense {
    licenseId: string;
    reason: string;
}

/** Near-instant dispatch receipt — not the real outcome, see `PlayerEventsSocketService` */
export interface DeviceControlTriggerResult {
    /** Absent when every targeted license was skipped, so nothing was dispatched */
    ack?: DeviceControlAck;
    /** Licenses that were not dispatched to; they never report back over the socket */
    skipped: DeviceControlSkippedLicense[];
}

/** Response shape of `POST /api/device-control` */
export interface ApiDeviceControlResponse {
    data: DeviceControlTriggerResult;
}
