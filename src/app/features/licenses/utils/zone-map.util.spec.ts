/** Core Imports */
import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';

/** Local Imports */
import { buildZoneIds, zoneKeyOf } from './zone-map.util';

/** A template zone with only the name the helpers read. */
function zone(name: string): ApiTemplateZone {
    return { name } as ApiTemplateZone;
}

describe('zone-map util', () => {
    it('[NTV-562 E1] keys a zone by its trimmed, lowercased name', () => {
        expect(zoneKeyOf('  Main ')).toBe('main');
    });

    it('[NTV-562 E1] numbers zones that share a name so each id is unique', () => {
        expect(buildZoneIds([zone('Main'), zone('Ticker'), zone('main ')])).toEqual([
            { id: 'main-1', key: 'main', occurrence: 1 },
            { id: 'ticker-1', key: 'ticker', occurrence: 1 },
            { id: 'main-2', key: 'main', occurrence: 2 },
        ]);
    });

    it('[NTV-562 E1] returns no ids for a template with no zones', () => {
        expect(buildZoneIds([])).toEqual([]);
    });
});
