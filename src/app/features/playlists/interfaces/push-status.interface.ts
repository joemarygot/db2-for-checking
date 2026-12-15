/** Core Imports */
import { ApiPlaylistPushHost, ApiPlaylistPushLicense, ApiPlaylistPushLicenseStatus } from '@core';

/** Filter chip of Push Status: every license, or one status. */
export type PushStatusFilter = 'all' | ApiPlaylistPushLicenseStatus;

/** How many licenses stand in each status of a push. */
export interface PushStatusCounts {
    /** Every license */
    total: number;
    /** Licenses waiting for their device to pick the update up */
    pending: number;
    /** Licenses whose device is downloading the update */
    updating: number;
    /** Licenses playing the latest playlist */
    done: number;
    /** Licenses whose device is offline */
    offline: number;
    /** Licenses whose update failed */
    failed: number;
}

/** What a Push Updates confirmation tells the user about the licenses it reaches. */
export interface PushTargetSummary {
    /** Licenses the push reaches */
    licenseCount: number;
    /** Hosts those licenses belong to */
    hostCount: number;
    /** Reached licenses whose device is offline */
    offlineCount: number;
}

/** A host as Push Status draws it: its licenses that pass the filter, and its own summary. */
export interface PushStatusHostRow {
    /** The host */
    host: ApiPlaylistPushHost;
    /** Licenses of the host that pass the filter */
    licenses: ApiPlaylistPushLicense[];
    /** Summary over all the host's licenses, whatever the filter */
    summary: PushSummaryPart[];
}

/** One part of the header summary, e.g. `1 failed`. */
export interface PushSummaryPart {
    /** Status the part names, which sets its colour */
    key: 'done' | ApiPlaylistPushLicenseStatus;
    /** Text shown for the part */
    text: string;
    /** Count of the part, which carries the status colour, e.g. `4 of 7` */
    value: string;
    /** Word that follows the count, e.g. `done` */
    label: string;
}
