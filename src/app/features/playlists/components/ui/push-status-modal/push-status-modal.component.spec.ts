import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
    ApiPlaylistPushHost,
    ApiPlaylistPushLicense,
    ApiPlaylistPushLicenseStatus,
    ApiPlaylistPushStatus,
} from '@core';
import { PushStatusModalComponent } from './push-status-modal.component';

const license = (
    licenseId: string,
    status: ApiPlaylistPushLicenseStatus,
    extra: Partial<ApiPlaylistPushLicense> = {},
): ApiPlaylistPushLicense => ({
    licenseId,
    licenseKey: `KEY-${licenseId}`,
    licenseAlias: `Player ${licenseId}`,
    screenId: `screen-${licenseId}`,
    screenName: `Screen ${licenseId}`,
    status,
    progress: null,
    message: `Message ${licenseId}`,
    updatedAt: '2026-10-26T12:00:00.000Z',
    ...extra,
});

const host = (id: string, licenses: ApiPlaylistPushLicense[]): ApiPlaylistPushHost => ({
    hostLocationId: id,
    hostLocationName: `Host ${id}`,
    address: `${id} Example Street`,
    licenses,
});

/** Made-up push: 5 licenses over 2 hosts, one of each interesting status. */
const STATUS: ApiPlaylistPushStatus = {
    playlistId: 'playlist-1',
    lastPushedAt: '2026-10-26T12:00:00.000Z',
    hosts: [
        host('a', [license('1', 'done'), license('2', 'offline')]),
        host('b', [
            license('3', 'failed'),
            license('4', 'updating', { progress: 64 }),
            license('5', 'done'),
        ]),
    ],
};

describe('PushStatusModalComponent', () => {
    let fixture: ComponentFixture<PushStatusModalComponent>;
    let retried: string[][];

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const byTestId = (id: string): HTMLElement[] =>
        Array.from(root().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
    const text = (id: string): string =>
        (byTestId(id)[0]?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const click = async (el: HTMLElement | undefined): Promise<void> => {
        el?.click();
        await fixture.whenStable();
    };

    const render = async (status: ApiPlaylistPushStatus | null = STATUS): Promise<void> => {
        fixture = TestBed.createComponent(PushStatusModalComponent);
        fixture.componentRef.setInput('isVisible', true);
        fixture.componentRef.setInput('status', status);
        retried = [];
        fixture.componentInstance.retry.subscribe((ids) => retried.push(ids));
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PushStatusModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();
    });

    it('summarises the push under the title, naming each status that has licenses', async () => {
        await render();

        expect(text('push-status-summary')).toContain('Last pushed');
        expect(text('push-status-summary')).toContain('2 of 5 done');
        expect(text('push-status-summary')).toContain('1 offline');
        expect(text('push-status-summary')).toContain('1 failed');
        expect(text('push-status-summary')).toContain('1 updating');
    });

    it('groups licenses under their hosts with each host tally', async () => {
        await render();

        expect(byTestId('push-status-host')).toHaveLength(2);
        expect(byTestId('push-status-row')).toHaveLength(5);
        expect(byTestId('push-status-host')[1].textContent).toContain('1 failed');
        expect(byTestId('push-status-host')[1].textContent).toContain('1 of 3 done');
    });

    it('names the first column Host Licenses', async () => {
        await render();

        const head = root().querySelector('.push-status__row--head');
        expect(head?.textContent).toContain('Host Licenses');
    });

    it('marks every row with its status, which colours the bar beside it', async () => {
        await render();

        const statuses = byTestId('push-status-row').map((row) => row.dataset['status']);
        expect(statuses.sort()).toEqual(['done', 'done', 'failed', 'offline', 'updating']);
    });

    it('shows an updating license without a percentage or a bar of its own', async () => {
        await render();

        const row = byTestId('push-status-row').find((el) => el.dataset['status'] === 'updating');
        expect(row?.textContent).toContain('Message 4');
        expect(row?.textContent).not.toContain('%');
        expect(row?.querySelector('.push-status__progress')).toBeNull();
    });

    it('filters the table by the chip picked, with the count on each chip', async () => {
        await render();
        expect(text('push-status-filter-failed')).toBe('Failed 1');
        expect(text('push-status-filter-all')).toBe('All 5');

        await click(byTestId('push-status-filter-failed')[0]);

        expect(byTestId('push-status-row')).toHaveLength(1);
        expect(byTestId('push-status-host')).toHaveLength(1);
        expect(byTestId('push-status-badge')[0].textContent?.trim()).toBe('Failed');
    });

    it('says so when a filter matches nothing', async () => {
        await render();

        await click(byTestId('push-status-filter-pending')[0]);

        expect(byTestId('push-status-row')).toHaveLength(0);
        expect(text('push-status-empty')).toBe('No licenses match this filter.');
    });

    it('folds a host away and opens it again', async () => {
        await render();

        await click(byTestId('push-status-host-toggle')[0]);
        expect(byTestId('push-status-row')).toHaveLength(3);

        await click(byTestId('push-status-host-toggle')[0]);
        expect(byTestId('push-status-row')).toHaveLength(5);
    });

    it('retries every failed license from Retry All Failed', async () => {
        await render();
        expect(text('push-status-retry-all')).toContain('Retry All Failed (1)');

        await click(byTestId('push-status-retry-all')[0]);

        expect(retried).toEqual([['3']]);
    });

    it('retries one license from its own Retry, which only a failed license has', async () => {
        await render();

        expect(byTestId('push-status-retry')).toHaveLength(1);
        await click(byTestId('push-status-retry')[0]);

        expect(retried).toEqual([['3']]);
    });

    it('disables the retry actions while there is nothing to retry or one is in flight', async () => {
        await render({ ...STATUS, hosts: [host('a', [license('1', 'done')])] });
        expect((byTestId('push-status-retry-all')[0] as HTMLButtonElement).disabled).toBe(true);

        await render();
        fixture.componentRef.setInput('isRetrying', true);
        await fixture.whenStable();
        expect((byTestId('push-status-retry-all')[0] as HTMLButtonElement).disabled).toBe(true);
        await click(byTestId('push-status-retry')[0]);
        expect(retried).toEqual([]);
    });

    it('says the playlist was never pushed before its first push', async () => {
        await render({ ...STATUS, lastPushedAt: null });

        expect(text('push-status-never-pushed')).toBe('This playlist has not been pushed yet.');
    });

    it('names a license by its key when it has no alias', async () => {
        await render({
            ...STATUS,
            hosts: [host('a', [license('1', 'done', { licenseAlias: null })])],
        });

        expect(byTestId('push-status-row')[0].textContent).toContain('KEY-1');
        expect(
            byTestId('push-status-row')[0].querySelector('.push-status__license-key'),
        ).toBeNull();
    });
});
