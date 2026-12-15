import { HttpParams } from '@angular/common/http';

import { MockRequest } from './mock-backend.types';
import { createStore, matchesFilters, query } from './mock-backend.util';

interface Row {
    id: string;
    name: string;
    status: string;
}

const ROWS: Row[] = [
    { id: '1', name: 'Alpha', status: 'on' },
    { id: '2', name: 'Bravo', status: 'off' },
    { id: '3', name: 'Charlie', status: 'on' },
];

function buildRequest(
    params: Record<string, string>,
    filters: MockRequest['filters'] = null,
): MockRequest {
    return {
        method: 'GET',
        path: '/api/rows',
        params: {},
        query: new HttpParams({ fromObject: params }),
        body: null,
        filters,
    };
}

describe('mock-backend util', () => {
    it('filters by _eq and _in operators', () => {
        expect(matchesFilters(ROWS[0], { status: { _eq: 'on' } })).toBe(true);
        expect(matchesFilters(ROWS[1], { status: { _in: ['on'] } })).toBe(false);
    });

    it('paginates and reports totals', () => {
        const res = query(ROWS, buildRequest({ page: '2', limit: '2' }));

        expect(res.data.map((r) => r.id)).toEqual(['3']);
        expect(res.meta.pagination.totalCount).toBe(3);
        expect(res.meta.pagination.totalPages).toBe(2);
    });

    it('searches the default fields and sorts descending', () => {
        const res = query(ROWS, buildRequest({ search: 'a', sortBy: 'name', sortOrder: 'desc' }), [
            'name',
        ]);

        expect(res.data.map((r) => r.name)).toEqual(['Charlie', 'Bravo', 'Alpha']);
    });

    it('applies filters from the request', () => {
        const res = query(ROWS, buildRequest({}, { status: { _eq: 'off' } }));

        expect(res.data.map((r) => r.id)).toEqual(['2']);
    });

    it('supports store CRUD', () => {
        const store = createStore<Row>(ROWS, 'id');

        const created = store.create({ name: 'Delta', status: 'on' });
        store.update('1', { name: 'Alpha 2' });

        expect(store.get('1')?.name).toBe('Alpha 2');
        expect(store.get(created.id)?.name).toBe('Delta');
        expect(store.remove('2')).toBe(true);
        expect(store.all().length).toBe(3);
    });
});
