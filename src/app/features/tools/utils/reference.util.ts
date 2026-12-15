/** Core Imports */
import { ReferenceKind, ReferenceValues } from '@core/services/admin-tools/admin-tools.interfaces';

/**
 * Turns a typed record into the plain text fields used by the table and the form.
 *
 * @param values - Record fields.
 * @returns Fields keyed by name.
 */
export function toFieldMap(values: ReferenceValues): Record<string, string> {
    return Object.fromEntries(Object.entries(values)) as Record<string, string>;
}

/**
 * Builds the typed record of a reference list from the form fields.
 *
 * @param kind - Reference list.
 * @param fields - Form fields keyed by name.
 * @returns The record fields, trimmed.
 */
export function toReferenceValues(
    kind: ReferenceKind,
    fields: Record<string, string>,
): ReferenceValues {
    const read = (key: string): string => (fields[key] ?? '').trim();

    switch (kind) {
        case 'xml':
            return { name: read('name') };
        case 'codes':
            return { code: read('code'), description: read('description'), module: read('module') };
        case 'cities':
            return { city: read('city'), state: read('state'), region: read('region') };
    }
}
