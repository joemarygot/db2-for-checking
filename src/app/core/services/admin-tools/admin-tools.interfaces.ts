/** Kinds of reference data managed on the Administrative Tools page. */
export type ReferenceKind = 'xml' | 'codes' | 'cities';

/** Fleet actions that apply to every online player. */
export type FleetAction = 'reboot-player' | 'reboot-pi' | 'renew-sockets' | 'delete-screenshots';

/** Fields of an XML tag. */
export interface XmlTagValues {
    /** Tag name used by the news template builder. */
    name: string;
}

/** Fields of an activity code. */
export interface ActivityCodeValues {
    /** Code stored in activity logs, for example `dealer_create_dealer`. */
    code: string;
    /** Sentence shown for the code. */
    description: string;
    /** Module the code belongs to. */
    module: string;
}

/** Fields of a city. */
export interface CityValues {
    /** City name. */
    city: string;
    /** State name. */
    state: string;
    /** Region code, for example `SE`. */
    region: string;
}

/** Record fields of each reference list. */
export interface ReferenceValuesByKind {
    /** XML tags. */
    xml: XmlTagValues;
    /** Activity codes. */
    codes: ActivityCodeValues;
    /** Cities. */
    cities: CityValues;
}

/** Record fields of any reference list. */
export type ReferenceValues = ReferenceValuesByKind[ReferenceKind];

/** One reference record from `/api/tools/reference/:kind`. */
export interface ApiReferenceItem<K extends ReferenceKind = ReferenceKind> {
    /** Record id. */
    itemId: string;
    /** Fields of the record. */
    values: ReferenceValuesByKind[K];
    /** ISO-8601 creation time. */
    createdAt: string;
}

/** Every reference list, keyed by kind. */
export type ReferenceLists = { [K in ReferenceKind]: ApiReferenceItem<K>[] };

/** Body of `POST /api/tools/reference/:kind` and `PUT /api/tools/reference/:kind/:itemId`. */
export interface SaveReferenceDto<K extends ReferenceKind = ReferenceKind> {
    /** Fields of the record. */
    values: ReferenceValuesByKind[K];
}

/** Body of `POST /api/tools/reference/:kind/delete`. */
export interface DeleteReferenceDto {
    /** Records to delete. */
    itemIds: string[];
}

/** Reply of `POST /api/tools/reference/:kind/delete`. */
export interface DeleteReferenceResult {
    /** Number of records deleted. */
    deleted: number;
}

/** Body of `POST /api/tools/script`. */
export interface SendScriptDto {
    /** Script sent to every online player. */
    script: string;
}

/** Reply of `POST /api/tools/script`. */
export interface SendScriptResult {
    /** Whether the script was accepted for delivery. */
    sent: boolean;
}

/** Reply of `POST /api/tools/actions/:action`. */
export interface FleetActionResult {
    /** Action that was requested. */
    action: FleetAction;
}

/** Player counts from `/api/tools/players`. */
export interface ApiPlayerSummary {
    /** Players that receive fleet actions. */
    total: number;
    /** Players currently online. */
    online: number;
    /** Players currently inactive. */
    inactive: number;
}

/** Global settings from `/api/tools/settings`. The API key is never returned. */
export interface ApiGlobalSettings {
    /** Vistar network id. */
    vistarNetworkId: string;
    /** Whether an API key is stored. */
    hasApiKey: boolean;
    /** ISO-8601 time of the last change. */
    updatedAt: string;
}

/** Body of `PUT /api/tools/settings`. */
export interface SaveGlobalSettingsDto {
    /** Vistar network id. */
    vistarNetworkId: string;
    /** New API key; omit to keep the stored one. */
    apiKey?: string;
}
