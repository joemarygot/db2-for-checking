/** Core Imports */
import { ApiGetAllResponse, ApiMeta, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import { MockRequest } from './mock-backend.types';

/**
 * Reads a dot-path value from an object.
 *
 * @param item - Source object.
 * @param path - Dot-separated key path.
 * @returns The value at the path, or undefined.
 */
export function getByPath(item: unknown, path: string): unknown {
    return path
        .split('.')
        .reduce<unknown>(
            (acc, key) =>
                acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined,
            item,
        );
}

/**
 * Generates a unique id for mock records, with a fallback for insecure contexts.
 *
 * @returns A uuid-shaped string.
 */
export function makeId(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
        Math.floor(Math.random() * 16).toString(16),
    );
}

/**
 * Builds the standard API meta block.
 *
 * @param page - Current page.
 * @param limit - Page size.
 * @param total - Total record count.
 * @returns The meta block.
 */
export function buildMeta(page: number, limit: number, total: number): ApiMeta {
    const totalPages = Math.max(1, Math.ceil(total / Math.max(limit, 1)));
    return {
        timestamp: new Date().toISOString(),
        statusCode: 200,
        pagination: {
            totalCount: total,
            page,
            limit,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
        },
    };
}

/**
 * Wraps a single record in the API envelope.
 *
 * @param data - The record.
 * @returns The envelope.
 */
export function single<T>(data: T): ApiSingleResponse<T> {
    return { data, meta: buildMeta(1, 1, 1) };
}

/**
 * Wraps an array in the API list envelope without paging.
 *
 * @param data - The records.
 * @returns The envelope.
 */
export function list<T>(data: T[]): ApiGetAllResponse<T> {
    return { data, meta: buildMeta(1, data.length || 1, data.length) };
}

/**
 * Tests a value against one operator object such as `{ _eq: 1 }`.
 *
 * @param value - Field value.
 * @param op - Operator map.
 * @returns True when every operator matches.
 */
function matchesOperators(value: unknown, op: Record<string, unknown>): boolean {
    const text = String(value ?? '').toLowerCase();
    return Object.entries(op).every(([key, arg]) => {
        switch (key) {
            case '_eq':
                return value === arg || String(value) === String(arg);
            case '_ne':
                return String(value) !== String(arg);
            case '_in':
                return (arg as unknown[]).map(String).includes(String(value));
            case '_nin':
                return !(arg as unknown[]).map(String).includes(String(value));
            case '_gt':
                return (value as number) > (arg as number);
            case '_gte':
                return (value as number) >= (arg as number);
            case '_lt':
                return (value as number) < (arg as number);
            case '_lte':
                return (value as number) <= (arg as number);
            case '_like':
            case '_ilike':
                return text.includes(String(arg).replace(/%/g, '').toLowerCase());
            default:
                return true;
        }
    });
}

/**
 * Tests an item against a filter tree.
 *
 * @param item - Record to test.
 * @param filters - Filter tree with `_and` / `_or` support.
 * @returns True when the item matches.
 */
export function matchesFilters(item: unknown, filters: Record<string, unknown>): boolean {
    return Object.entries(filters).every(([key, cond]) => {
        if (key === '_or') {
            const branches = cond as Record<string, unknown>[];
            return branches.length === 0 || branches.some((b) => matchesFilters(item, b));
        }
        if (key === '_and') {
            return (cond as Record<string, unknown>[]).every((b) => matchesFilters(item, b));
        }
        if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
            const record = cond as Record<string, unknown>;
            if (Object.keys(record).some((k) => k.startsWith('_'))) {
                return matchesOperators(getByPath(item, key), record);
            }
            return matchesFilters(getByPath(item, key), record);
        }
        return String(getByPath(item, key)) === String(cond);
    });
}

/**
 * Applies `filters`, `search`, `sortBy` / `sortOrder`, and `page` / `limit` to a collection.
 *
 * @param items - Full collection.
 * @param req - Mock request carrying the query.
 * @param defaultSearchFields - Fields searched when `searchFields` is absent.
 * @returns A paginated API list response.
 */
export function query<T>(
    items: T[],
    req: MockRequest,
    defaultSearchFields: string[] = [],
): ApiGetAllResponse<T> {
    let result = items;

    if (req.filters) {
        const filters = req.filters as Record<string, unknown>;
        result = result.filter((item) => matchesFilters(item, filters));
    }

    const search = req.query.get('search')?.trim().toLowerCase();
    if (search) {
        const fields = req.query.get('searchFields')?.split(',') ?? defaultSearchFields;
        result = result.filter((item) =>
            fields.some((f) =>
                String(getByPath(item, f) ?? '')
                    .toLowerCase()
                    .includes(search),
            ),
        );
    }

    const sortBy = req.query.get('sortBy');
    if (sortBy) {
        const dir = req.query.get('sortOrder')?.toLowerCase() === 'desc' ? -1 : 1;
        result = [...result].sort((a, b) => {
            const av = getByPath(a, sortBy) as string | number;
            const bv = getByPath(b, sortBy) as string | number;
            return av === bv ? 0 : av > bv ? dir : -dir;
        });
    }

    const page = Math.max(1, Number(req.query.get('page')) || 1);
    const limit = Math.max(1, Number(req.query.get('limit')) || result.length || 1);
    return {
        data: result.slice((page - 1) * limit, page * limit),
        meta: buildMeta(page, limit, result.length),
    };
}

/** In-memory collection with CRUD helpers. */
export interface MockStore<T> {
    /** Returns all records. */
    all(): T[];
    /** Returns the record with the id, or undefined. */
    get(id: string): T | undefined;
    /** Adds a record, generating an id when missing, and returns it. */
    create(data: Partial<T>): T;
    /** Merges fields into a record and returns it, or undefined when missing. */
    update(id: string, data: Partial<T>): T | undefined;
    /** Removes a record and returns whether it existed. */
    remove(id: string): boolean;
}

/**
 * Creates an in-memory store seeded with records.
 *
 * @param seed - Initial records.
 * @param idKey - Property holding the record id.
 * @returns The store.
 */
export function createStore<T extends object>(seed: T[], idKey: string): MockStore<T> {
    let items: T[] = [...seed];
    const idOf = (item: T): string => String((item as Record<string, unknown>)[idKey]);
    return {
        all: () => items,
        get: (id) => items.find((item) => idOf(item) === id),
        create: (data) => {
            const record = { [idKey]: makeId(), ...data } as T;
            items = [record, ...items];
            return record;
        },
        update: (id, data) => {
            const current = items.find((item) => idOf(item) === id);
            if (!current) return undefined;
            const next = { ...current, ...data };
            items = items.map((item) => (item === current ? next : item));
            return next;
        },
        remove: (id) => {
            const before = items.length;
            items = items.filter((item) => idOf(item) !== id);
            return items.length < before;
        },
    };
}
