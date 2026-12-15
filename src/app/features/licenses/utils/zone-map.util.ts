import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';

/** A template zone's identity on the content tab: its key, its id and its occurrence. */
export interface UiZoneKey {
    /** Unique id of the zone: its key and its occurrence, e.g. `main-2`. */
    id: string;
    /** Zone name, trimmed and lowercased, shared by zones of the same name. */
    key: string;
    /** 1-based position of this zone among the template's zones with the same name. */
    occurrence: number;
}

/**
 * Key a zone is matched by, the same for the template's zones and the screen's playlists.
 *
 * @param name - The zone name.
 * @returns The zone name, trimmed and lowercased.
 */
export function zoneKeyOf(name: string): string {
    return name.trim().toLowerCase();
}

/**
 * Gives every template zone a unique id, so zones that share a name (two `Main` zones, say)
 * stay apart on the zone map and in the playlist lookup.
 *
 * @param zones - The template's zones, in template order.
 * @returns One key per zone, in the same order.
 */
export function buildZoneIds(zones: ApiTemplateZone[]): UiZoneKey[] {
    const seen = new Map<string, number>();

    return zones.map((zone) => {
        const key = zoneKeyOf(zone.name);
        const occurrence = (seen.get(key) ?? 0) + 1;
        seen.set(key, occurrence);

        return { id: `${key}-${occurrence}`, key, occurrence };
    });
}
