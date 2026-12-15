/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EMPTY, Subject } from 'rxjs';

/** Core Imports */
import { AdvertisersService, ApiHostLocation, HostsService } from '@core';
import { FoldersService } from '@core/services/folders/folders.service';

/** Local Imports */
import { FolderFormMode, FolderFormOption, UiMediaFolder } from '../../interfaces';
import { FolderFormModalComponent } from './folder-form-modal.component';

/** Protected members of the modal the specs read */
type FolderFormProbe = Record<
    'title' | 'subtitle' | 'submitText' | 'hostLabel' | 'advertiserLabel' | 'advertiserHint',
    () => string
> & {
    /** Whether the submit button is disabled */
    isSubmitDisabled: () => boolean;

    /** Currently selected host option */
    selectedHost: () => FolderFormOption[];
};

describe('FolderFormModalComponent', () => {
    let fixture: ComponentFixture<FolderFormModalComponent>;

    /** Typed view of the modal's protected members */
    const probe = (): FolderFormProbe => fixture.componentInstance as unknown as FolderFormProbe;

    /** The heading, subtitle and submit label the modal would show. */
    const copy = (): { title: string; subtitle: string; submitText: string } => {
        const component = probe();
        return {
            title: component.title(),
            subtitle: component.subtitle(),
            submitText: component.submitText(),
        };
    };

    /** The host and advertiser field labels and hint the modal would show. */
    const fields = (): { hostLabel: string; advertiserLabel: string; advertiserHint: string } => {
        const component = probe();
        return {
            hostLabel: component.hostLabel(),
            advertiserLabel: component.advertiserLabel(),
            advertiserHint: component.advertiserHint(),
        };
    };

    const folder = (ids: Partial<UiMediaFolder>): UiMediaFolder =>
        ({ folderId: 'folder-1', name: 'Lobby', ...ids }) as UiMediaFolder;

    /** Opens the form in the given mode for the given folder, without rendering the modal. */
    const open = (mode: FolderFormMode, target: UiMediaFolder | null): void => {
        fixture.componentRef.setInput('mode', mode);
        fixture.componentRef.setInput('folder', target);
        fixture.detectChanges();
    };

    /** Pending host name lookup the test resolves by hand */
    let hostLookup$: Subject<Partial<ApiHostLocation>>;

    /** Pending advertiser name lookup the test resolves by hand */
    let advertiserLookup$: Subject<unknown>;

    /** Query helper over the rendered modal, which the pantry may portal into the body */
    const query = (testId: string): HTMLElement | null =>
        document.querySelector(`[data-testid="${testId}"]`);

    beforeEach(async () => {
        hostLookup$ = new Subject<Partial<ApiHostLocation>>();
        advertiserLookup$ = new Subject<unknown>();

        await TestBed.configureTestingModule({
            imports: [FolderFormModalComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: HostsService,
                    useValue: {
                        getHostsByDealer: vi.fn().mockReturnValue(EMPTY),
                        getHostById: vi.fn(() => hostLookup$),
                    },
                },
                {
                    provide: AdvertisersService,
                    useValue: {
                        getDealerAdvertisers: vi.fn().mockReturnValue(EMPTY),
                        getById: vi.fn(() => advertiserLookup$),
                    },
                },
                { provide: FoldersService, useValue: {} },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(FolderFormModalComponent);
        fixture.componentRef.setInput('isVisible', false);
    });

    describe('assigned name loader', () => {
        beforeEach(() => {
            open('reassign', folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }));
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
        });

        it('shows skeletons instead of the host and advertiser fields while their names load', () => {
            expect(query('folder-form-modal-host-skeleton')).toBeTruthy();
            expect(query('folder-form-modal-advertiser-skeleton')).toBeTruthy();
            expect(query('folder-form-modal-host')).toBeNull();
            expect(query('folder-form-modal-advertiser')).toBeNull();
        });

        it('blocks submit until both names have loaded', () => {
            expect(probe().isSubmitDisabled()).toBe(true);
        });

        it('swaps each skeleton for its field once that name arrives', () => {
            hostLookup$.next({ hostLocationId: 'h-1', hostLocationName: 'SM Mall' });
            hostLookup$.complete();
            fixture.detectChanges();

            expect(query('folder-form-modal-host-skeleton')).toBeNull();
            expect(query('folder-form-modal-host')).toBeTruthy();
            expect(probe().selectedHost()).toEqual([{ label: 'SM Mall', value: 'h-1' }]);
            expect(query('folder-form-modal-advertiser-skeleton')).toBeTruthy();

            advertiserLookup$.next({ clientInformation: { businessName: 'Jollibee' } });
            advertiserLookup$.complete();
            fixture.detectChanges();

            expect(query('folder-form-modal-advertiser-skeleton')).toBeNull();
            expect(query('folder-form-modal-advertiser')).toBeTruthy();
        });

        it('drops the skeleton when the lookup fails', () => {
            hostLookup$.error(new Error('boom'));
            fixture.detectChanges();

            expect(query('folder-form-modal-host-skeleton')).toBeNull();
            expect(query('folder-form-modal-host')).toBeTruthy();
        });
    });

    describe('reassign copy', () => {
        it('[E13] reads as Assign Folder / Assign for a folder with no host or advertiser', () => {
            open('reassign', folder({}));

            expect(copy()).toEqual({
                title: 'Assign Folder',
                subtitle: 'Assign the folder to a host and advertiser',
                submitText: 'Assign',
            });
        });

        it('[E13] reads as Assign Folder / Assign for a folder with only a host', () => {
            open('reassign', folder({ hostLocationId: 'h-1' }));

            expect(copy().title).toBe('Assign Folder');
            expect(copy().submitText).toBe('Assign');
        });

        it('[E13] keeps the Reassign Folder / Update copy for a fully assigned folder', () => {
            open('reassign', folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }));

            expect(copy()).toEqual({
                title: 'Reassign Folder',
                subtitle: 'Assign the folder to a different host or advertiser',
                submitText: 'Update',
            });
        });

        it('labels the fields Reassign Host / Reassign Advertiser for a fully assigned folder', () => {
            open('reassign', folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }));

            expect(fields()).toEqual({
                hostLabel: 'Reassign Host',
                advertiserLabel: 'Reassign Advertiser',
                advertiserHint: 'Select a host to reassign an advertiser',
            });
        });

        it('labels the fields Assign Host / Assign Advertiser while the folder is not fully assigned', () => {
            open('reassign', folder({ hostLocationId: 'h-1' }));

            expect(fields()).toEqual({
                hostLabel: 'Assign Host',
                advertiserLabel: 'Assign Advertiser',
                advertiserHint: 'Select a host to assign an advertiser',
            });
        });

        it('renders the field label that matches the title', () => {
            open('reassign', folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }));
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();

            const labels = Array.from(
                document.querySelectorAll<HTMLElement>('.folder-form__field-label'),
            ).map((el) => el.textContent?.trim());
            expect(labels).toContain('Reassign Host');
        });

        it('[E13] leaves the rename copy alone for an unassigned folder', () => {
            open('rename', folder({}));

            expect(copy().title).toBe('Rename Folder');
            expect(copy().submitText).toBe('Save Changes');
        });
    });
});
