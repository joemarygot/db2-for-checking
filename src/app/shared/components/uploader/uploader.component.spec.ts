import { provideZonelessChangeDetection, Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentService, FilestackUploadService, MediaLibraryService } from '@core';
import { Uploader, UploadFile } from '@ntv360/component-pantry';
import { of } from 'rxjs';
import type { Mock } from 'vitest';

import { UploaderComponent } from './uploader.component';

describe('UploaderComponent', () => {
    let component: UploaderComponent;
    let fixture: ComponentFixture<UploaderComponent>;
    let uploadFiles: Mock;
    let suggestName: Mock;

    /** Swaps the pantry `Uploader` view query for a stub exposing only what a test reads. */
    const setPantry = (target: UploaderComponent, pantry: object): void => {
        target['uploaderComponent'] = (() => pantry) as unknown as Signal<Uploader | undefined>;
    };

    /** Stands in for the real pantry `Uploader`, which `onUploadFiles` reads the active tab off. */
    const stubUploaderComponent = (activeTab: string): void => {
        setPantry(component, { activeTab: () => activeTab });
    };

    /** Minimal `UploadFile` stand-in; only the fields the duplicate-check pipeline reads matter. */
    const uploadFile = (overrides: {
        id: string;
        currentName: string;
        extension?: string;
    }): UploadFile =>
        ({
            file: new File([''], `${overrides.currentName}.${overrides.extension ?? 'png'}`),
            originalName: overrides.currentName,
            currentName: overrides.currentName,
            extension: overrides.extension ?? 'png',
            mimeType: 'image/png',
            size: 1024,
            previewUrl: '',
            status: 'idle',
            isDuplicate: false,
            isRenaming: false,
            progress: 0,
            error: null,
            id: overrides.id,
        }) as unknown as UploadFile;

    /** Runs the private duplicate-check pipeline directly, bypassing the selection debounce. */
    const runDuplicateCheck = (files: UploadFile[]): Promise<void> =>
        new Promise((resolve) => {
            component['checkFilesForDuplicates'](files).subscribe({ complete: resolve });
        });

    beforeEach(async () => {
        uploadFiles = vi.fn().mockName('uploadFiles');
        suggestName = vi.fn().mockName('suggestName');

        await TestBed.configureTestingModule({
            imports: [UploaderComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-key' } } },
                },
                { provide: MediaLibraryService, useValue: { suggestName } },
                { provide: FilestackUploadService, useValue: { uploadFiles } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(UploaderComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('showUploader', false);
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('upload button vs. the validation error banner', () => {
        it('stays enabled for a valid queue while a rejected-file banner is shown', () => {
            const state = {
                selectedForUpload: signal([{ id: 'a' }]),
                isUploading: signal(false),
                isCheckingDuplicates: signal(false),
                hasSelectedBlockedFiles: signal(false),
                hasSelectedDuplicates: signal(false),
                noProviderConfigured: signal(false),
                validationErrors: signal([{ prefix: 'File type not allowed', files: [] }]),
                uploadButtonDisabled: signal(true),
            };

            component['ignoreValidationBannerForUploadButton'](state as unknown as Uploader);

            expect(state.uploadButtonDisabled()).toBe(false);
            state.hasSelectedDuplicates.set(true);
            expect(state.uploadButtonDisabled()).toBe(true);
        });
    });

    describe('requiring a folder on the Specific Folder tab', () => {
        it('blocks the upload and emits uploadBlocked when no folder is selected', () => {
            stubUploaderComponent('specific-folder');
            fixture.componentRef.setInput('specificFolderSelected', false);
            const blocked = vi.fn().mockName('blocked');
            component.uploadBlocked.subscribe(blocked);

            component['onUploadFiles']([]);

            expect(blocked).toHaveBeenCalled();
            expect(uploadFiles).not.toHaveBeenCalled();
        });

        it('proceeds when a folder is selected', () => {
            stubUploaderComponent('specific-folder');
            fixture.componentRef.setInput('specificFolderSelected', true);
            const blocked = vi.fn().mockName('blocked');
            component.uploadBlocked.subscribe(blocked);

            component['onUploadFiles']([]);

            expect(blocked).not.toHaveBeenCalled();
            expect(uploadFiles).toHaveBeenCalled();
        });

        it('does not block on a tab other than Specific Folder, regardless of the input', () => {
            stubUploaderComponent('computer');
            fixture.componentRef.setInput('specificFolderSelected', false);
            const blocked = vi.fn().mockName('blocked');
            component.uploadBlocked.subscribe(blocked);

            component['onUploadFiles']([]);

            expect(blocked).not.toHaveBeenCalled();
            expect(uploadFiles).toHaveBeenCalled();
        });

        it('flags isFolderPickRequired only on the Specific Folder tab with nothing picked', () => {
            stubUploaderComponent('specific-folder');
            fixture.componentRef.setInput('specificFolderSelected', false);
            expect(component['isFolderPickRequired']()).toBe(true);

            fixture.componentRef.setInput('specificFolderSelected', true);
            expect(component['isFolderPickRequired']()).toBe(false);

            stubUploaderComponent('computer');
            fixture.componentRef.setInput('specificFolderSelected', false);
            expect(component['isFolderPickRequired']()).toBe(false);
        });
    });

    describe('background mode close, cancel and finish rules', () => {
        const file = (id: string, name: string, status: string): UploadFile =>
            ({ ...uploadFile({ id, currentName: name, extension: 'mp4' }), status }) as UploadFile;

        /** Pantry stand-in with the live state the close rules read */
        const stubPantry = (files: UploadFile[], isUploading = false) => {
            const pantry = {
                selectedFiles: signal(files),
                isUploading: signal(isUploading),
                hasFiles: signal(files.length > 0),
                cancelUpload: vi.fn(),
            };
            setPantry(component, pantry);
            return pantry;
        };

        beforeEach(() => {
            fixture.componentRef.setInput('backgroundMode', true);
        });

        it('closes an empty uploader without asking', () => {
            stubPantry([]);
            const closed = vi.fn();
            component.closeUploader.subscribe(closed);

            component['requestClose']();

            expect(closed).toHaveBeenCalled();
            expect(component['closeConfirmMode']()).toBeNull();
        });

        it('asks "Discard Selected Files?" naming the picked files', () => {
            stubPantry([
                file('a', 'one', 'pending'),
                file('b', 'two', 'pending'),
                file('c', 'three', 'pending'),
                file('d', 'four', 'pending'),
            ]);

            component['requestClose']();

            const copy = component['closeConfirmCopy']();
            expect(component['closeConfirmMode']()).toBe('discard-selected');
            expect(copy?.title).toBe('Discard Selected Files?');
            expect(copy?.message).toContain('4 files are selected');
            expect(copy?.message).toContain('one.mp4, two.mp4, three.mp4 and 1 more');
            expect(copy?.confirmText).toBe('Discard Files');
        });

        it('truncates a long file name in the copy and offers the full name as a tooltip', () => {
            const longName = 'd'.repeat(80);
            stubPantry([file('a', longName, 'pending')]);

            component['requestClose']();

            const copy = component['closeConfirmCopy']();
            expect(copy?.message).toContain(`${'d'.repeat(32)}….mp4`);
            expect(copy?.message).not.toContain(longName);
            expect(component['closeConfirmTooltip']()).toBe(`${longName}.mp4`);
        });

        it('has no tooltip when no file name is truncated', () => {
            stubPantry([file('a', 'short', 'pending')]);

            component['requestClose']();

            expect(component['closeConfirmTooltip']()).toBe('');
        });

        it('asks "Discard Unfinished Uploads?" mid-upload and keeps the finished files', () => {
            const pantry = stubPantry(
                [file('a', 'one', 'uploaded'), file('b', 'two', 'uploading')],
                true,
            );
            component['activeBatchIds'].set(['a', 'b']);
            const kept = vi.fn();
            component.cancelledWithKept.subscribe(kept);

            component['requestClose']();
            const copy = component['closeConfirmCopy']();
            expect(copy?.title).toBe('Discard Unfinished Upload?');
            expect(copy?.message).toContain('1 of 2 files is still uploading: two.mp4');
            expect(copy?.message).toContain('The 1 that finished stays in your library.');

            component['onConfirmClose']();

            expect(pantry.cancelUpload).toHaveBeenCalled();
            expect(kept).toHaveBeenCalledWith({ kept: 1, total: 2 });
        });

        it('keeps a finished batch open in place instead of showing a result modal', () => {
            stubPantry([file('a', 'one', 'uploaded')]);
            const closed = vi.fn();
            component.closeUploader.subscribe(closed);

            component['settleUploadBatch'](['a'], [file('a', 'one', 'uploaded')]);

            expect(component['batchSettled']()).toBe(true);
            expect(component['uploadResultModal']()).toBeNull();
            expect(closed).not.toHaveBeenCalled();

            component['requestClose']();
            expect(closed).toHaveBeenCalled();
        });

        it('relabels the footer primary for each step', () => {
            const pantry = {
                ...stubPantry([]),
                footerActionLabel: signal('Upload (1) Content'),
                selectedForUpload: signal([]),
                isCheckingDuplicates: signal(false),
                hasSelectedBlockedFiles: signal(false),
                hasSelectedDuplicates: signal(false),
                noProviderConfigured: signal(false),
                uploadButtonDisabled: signal(true),
            };

            component['ignoreValidationBannerForUploadButton'](pantry as unknown as Uploader);

            expect(pantry.footerActionLabel()).toBe('Upload (1) Content');
            expect(pantry.uploadButtonDisabled()).toBe(true);
            pantry.hasFiles.set(true);
            pantry.isUploading.set(true);
            expect(pantry.footerActionLabel()).toBe('Continue in Background');
            expect(pantry.uploadButtonDisabled()).toBe(false);
            pantry.isUploading.set(false);
            component['batchSettled'].set(true);
            expect(pantry.footerActionLabel()).toBe('Done');
        });

        it('[E4] onBackgroundCancel emits uploadMore once the batch is settled', () => {
            stubPantry([file('a', 'one', 'uploaded')]);
            component['batchSettled'].set(true);
            const uploadMore = vi.fn();
            component.uploadMore.subscribe(uploadMore);
            const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };

            component['onBackgroundCancel'](event as unknown as MouseEvent);

            expect(uploadMore).toHaveBeenCalled();
        });

        it('[E5] onBackgroundCancel routes to requestClose mid-upload when not settled', () => {
            stubPantry([file('a', 'one', 'uploading')], true);
            const closed = vi.fn();
            component.closeUploader.subscribe(closed);
            const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };

            component['onBackgroundCancel'](event as unknown as MouseEvent);

            expect(component['closeConfirmMode']()).toBe('discard-uploads');
        });

        it('onBackgroundCancel asks before discarding picked files, like the close button', () => {
            stubPantry([file('a', 'one', 'pending')]);
            const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };

            component['onBackgroundCancel'](event as unknown as MouseEvent);

            expect(component['closeConfirmMode']()).toBe('discard-selected');
        });

        it('asks before discarding a retry the pantry no longer tracks, then aborts it', () => {
            stubPantry([file('a', 'one', 'error')]);
            component['batchSettled'].set(true);
            fixture.componentRef.setInput('externallyUploading', true);
            const cancelBatch = vi.fn();
            component['onCancelUpload'] = cancelBatch;

            component['requestClose']();
            expect(component['closeConfirmMode']()).toBe('discard-uploads');

            component['onConfirmClose']();
            expect(cancelBatch).toHaveBeenCalled();
        });

        it('drops the uploaded files when files are added after the upload finished', () => {
            const pantry = {
                ...stubPantry([file('a', 'one', 'uploaded'), file('b', 'two', 'pending')]),
                uploadComplete: signal(true),
            };
            setPantry(component, pantry);
            component['batchSettled'].set(true);
            const cleared = vi.fn();
            component.batchCleared.subscribe(cleared);

            component['onFilesSelected']([file('b', 'two', 'pending')]);

            expect(pantry.selectedFiles().map((f: UploadFile) => f.id)).toEqual(['b']);
            expect(pantry.uploadComplete()).toBe(false);
            expect(component['batchSettled']()).toBe(false);
            expect(cleared).toHaveBeenCalled();
        });

        it('does not close a new uploader for a close request made before it existed', async () => {
            const other = TestBed.createComponent(UploaderComponent);
            other.componentRef.setInput('showUploader', false);
            other.componentRef.setInput('backgroundMode', true);
            other.componentRef.setInput('closeRequest', 3);
            const closed = vi.fn();
            other.componentInstance.closeUploader.subscribe(closed);

            other.detectChanges();
            await other.whenStable();
            expect(closed).not.toHaveBeenCalled();

            other.componentRef.setInput('closeRequest', 4);
            other.detectChanges();
            await other.whenStable();
            expect(closed).toHaveBeenCalled();
        });

        it('[E6] onBackgroundPrimary emits minimizeRequested mid-upload', () => {
            stubPantry([file('a', 'one', 'uploading')], true);
            const minimizeRequested = vi.fn();
            component.minimizeRequested.subscribe(minimizeRequested);
            const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };

            component['onBackgroundPrimary'](event as unknown as MouseEvent);

            expect(minimizeRequested).toHaveBeenCalled();
        });

        it('[E3] onBackgroundPrimary does nothing when idle (not uploading, not settled)', () => {
            stubPantry([]);
            const minimizeRequested = vi.fn();
            component.minimizeRequested.subscribe(minimizeRequested);
            const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };

            component['onBackgroundPrimary'](event as unknown as MouseEvent);

            expect(minimizeRequested).not.toHaveBeenCalled();
            expect(event.preventDefault).not.toHaveBeenCalled();
        });

        it('[E7] selectionChange emits the names of files not yet uploaded or failed', async () => {
            // Overridden before the first stabilization: the effect's reactive dependency on
            // `uploaderComponent` is established on its first run, so swapping the stub in on an
            // already-stabilized component (as the other background-mode tests do, for methods
            // they call directly) would not be picked up by this effect on its own.
            const other = TestBed.createComponent(UploaderComponent);
            const selectedFiles = signal<UploadFile[]>([
                file('a', 'one', 'pending'),
                file('b', 'two', 'uploaded'),
                file('c', 'three', 'error'),
            ]);
            setPantry(other.componentInstance, { selectedFiles });
            other.componentRef.setInput('showUploader', false);
            other.componentRef.setInput('backgroundMode', true);
            const selectionChange = vi.fn();
            other.componentInstance.selectionChange.subscribe(selectionChange);

            other.detectChanges();
            await other.whenStable();

            expect(selectionChange).toHaveBeenLastCalledWith(['one.mp4']);
        });
    });

    describe('two same-named files in one batch against a lowest-free-suffix backend', () => {
        it('gives the second file the next free suffix instead of repeating the first', async () => {
            const taken = new Set(['spider', 'spider_2']);
            suggestName.mockImplementation((title: string) => {
                const base = title.replace(/_\d+$/, '');
                let name = title;
                for (let n = 1; taken.has(name); n++) name = `${base}_${n}`;
                return of({ suggestedTitle: name, suggestedFileName: `${name}.png` });
            });

            const first = uploadFile({ id: 'f1', currentName: 'spider' });
            const second = uploadFile({ id: 'f2', currentName: 'spider' });
            await runDuplicateCheck([first, second]);

            const resolved = component['resolvedDuplicates'];
            expect(resolved.get('f1')?.suggestedName).toBe('spider_1');
            expect(resolved.get('f2')?.suggestedName).toBe('spider_3');
        });
    });

    describe('picking a name again after an earlier pick of it was uploaded', () => {
        it('asks the backend again so the next free suffix is suggested', async () => {
            suggestName.mockReturnValue(
                of({ suggestedTitle: 'spider_3', suggestedFileName: 'spider_3.png' }),
            );

            const second = uploadFile({ id: 'f2', currentName: 'spider' });
            await runDuplicateCheck([second]);

            expect(suggestName).toHaveBeenCalledTimes(1);
            expect(component['resolvedDuplicates'].get('f2')).toEqual(
                expect.objectContaining({ isDuplicate: true, suggestedName: 'spider_3' }),
            );
        });
    });

    describe("reconciling a duplicate flag after pantry's own Accept button renamed it", () => {
        it("retracts the stale flag once the file's current name matches what was suggested", () => {
            // Pantry's "Accept"/"Accept all" rename the file locally without emitting any
            // event this wrapper can observe, so this is seeded directly to simulate that —
            // exactly the state left behind right after an Accept click.
            component['resolvedDuplicates'].set('f1', {
                fileId: 'f1',
                isDuplicate: true,
                suggestedName: 'spider_1',
            });
            // Set by the earlier real publish that first flagged it — retraction only reaches
            // the pantry for a fileId it was actually told about before (see `publishDuplicates`).
            component['publishedDuplicateIds'].add('f1');

            const accepted = uploadFile({ id: 'f1', currentName: 'spider_1' });
            component['reconcileAcceptedDuplicates']([accepted]);

            expect(component['resolvedDuplicates'].has('f1')).toBe(false);
            expect(component['duplicateFiles']()).toContainEqual(
                expect.objectContaining({ fileId: 'f1', isDuplicate: false }),
            );
        });

        it('leaves a still-pending file (not yet accepted) untouched', () => {
            component['resolvedDuplicates'].set('f1', {
                fileId: 'f1',
                isDuplicate: true,
                suggestedName: 'spider_1',
            });

            // Current name has not changed yet — the suggestion is still just a suggestion.
            const stillPending = uploadFile({ id: 'f1', currentName: 'spider' });
            component['reconcileAcceptedDuplicates']([stillPending]);

            expect(component['resolvedDuplicates'].get('f1')).toEqual(
                expect.objectContaining({ isDuplicate: true, suggestedName: 'spider_1' }),
            );
        });
    });

    describe('preserving casing in a bumped suggestion', () => {
        it('grafts the backend-proposed number onto the originally typed/picked casing', () => {
            expect(component['preserveCasing']('Spider_2', 'spider_3')).toBe('Spider_3');
            expect(component['preserveCasing']('Spider', 'spider_1')).toBe('Spider_1');
        });

        it('falls back to the backend suggestion verbatim when it carries no numeric suffix', () => {
            expect(component['preserveCasing']('Spider', 'spider-renamed')).toBe('spider-renamed');
        });

        it("keeps a mixed-case dropped file's casing through the fresh-pick duplicate check", async () => {
            // "Spider" (capital S) collides with an existing lowercase "spider" — the backend's
            // own suggestion comes back lowercase, as it does in production.
            suggestName.mockReturnValue(
                of({ suggestedTitle: 'spider_1', suggestedFileName: 'spider_1.mp4' }),
            );

            const file = uploadFile({ id: 'f1', currentName: 'Spider', extension: 'mp4' });
            await runDuplicateCheck([file]);

            expect(component['resolvedDuplicates'].get('f1')).toEqual(
                expect.objectContaining({ isDuplicate: true, suggestedName: 'Spider_1' }),
            );
        });

        it('keeps that casing through a further local bump against a batch sibling', async () => {
            // The backend only knows the base name is taken; a second file with the same
            // (differently-cased) original name must bump past the first one locally, via
            // `claimedNames`, while keeping ITS OWN casing.
            suggestName.mockImplementation((title: string) =>
                title.trim().toLowerCase() === 'spider'
                    ? of({ suggestedTitle: 'spider_1', suggestedFileName: 'spider_1.mp4' })
                    : of({ suggestedTitle: title, suggestedFileName: `${title}.mp4` }),
            );

            const files = [
                uploadFile({ id: 'f1', currentName: 'Spider', extension: 'mp4' }),
                uploadFile({ id: 'f2', currentName: 'SPIDER', extension: 'mp4' }),
            ];
            await runDuplicateCheck(files);

            expect(component['resolvedDuplicates'].get('f1')).toEqual(
                expect.objectContaining({ suggestedName: 'Spider_1' }),
            );
            expect(component['resolvedDuplicates'].get('f2')).toEqual(
                expect.objectContaining({ suggestedName: 'SPIDER_2' }),
            );
        });
    });

    describe('jumping past the higher of the tried suffix and the backend suggestion', () => {
        it('[E19] bumps past the backend-suggested suffix when it is higher than the tried one', async () => {
            // The batch sibling is tried as "image_1" (claimed already), but the backend's
            // own suggestion for it jumps straight to "image_5" (someone else persisted that
            // name meanwhile) — the next local candidate must clear both, landing on image_6.
            suggestName.mockImplementation((title: string) =>
                title.trim().toLowerCase() === 'image_1'
                    ? of({ suggestedTitle: 'image_5', suggestedFileName: 'image_5.png' })
                    : of({ suggestedTitle: title, suggestedFileName: `${title}.png` }),
            );

            const files = [
                uploadFile({ id: 'f1', currentName: 'image_1' }),
                uploadFile({ id: 'f2', currentName: 'image_1' }),
            ];
            await runDuplicateCheck(files);

            expect(component['resolvedDuplicates'].get('f2')).toEqual(
                expect.objectContaining({ suggestedName: 'image_6' }),
            );
        });

        it('[E20] skips multiple already-claimed suffixes locally in one pass', async () => {
            // Three siblings share "image" as their original name; the backend only ever
            // reports the base name taken, so each retry must be resolved against
            // `claimedNames` alone, without walking the backend one suffix at a time.
            suggestName.mockImplementation((title: string) =>
                title.trim().toLowerCase() === 'image'
                    ? of({ suggestedTitle: 'image_1', suggestedFileName: 'image_1.png' })
                    : of({ suggestedTitle: title, suggestedFileName: `${title}.png` }),
            );

            const files = [
                uploadFile({ id: 'f1', currentName: 'image' }),
                uploadFile({ id: 'f2', currentName: 'image' }),
                uploadFile({ id: 'f3', currentName: 'image' }),
            ];
            await runDuplicateCheck(files);

            expect(component['resolvedDuplicates'].get('f2')).toEqual(
                expect.objectContaining({ suggestedName: 'image_2' }),
            );
            expect(component['resolvedDuplicates'].get('f3')).toEqual(
                expect.objectContaining({ suggestedName: 'image_3' }),
            );
        });
    });

    describe('removing a sibling after its auto-suggestions were accepted', () => {
        it('renumbers an accepted suggestion down to the lowest free suffix', async () => {
            suggestName.mockImplementation((title: string) =>
                of({ suggestedTitle: title, suggestedFileName: `${title}.png` }),
            );
            const first = uploadFile({ id: 'f1', currentName: 'image' });
            const third = {
                ...uploadFile({ id: 'f3', currentName: 'image_3' }),
                originalName: 'image',
                status: 'renamed',
            } as unknown as UploadFile;
            const selected = signal<UploadFile[]>([first, third]);
            setPantry(component, { selectedFiles: selected });
            component['knownFileIds'] = new Set(['f1', 'f2', 'f3']);
            component['claimedStems'].set('f1', 'image.png');
            component['claimedStems'].set('f3', 'image_3.png');
            component['acceptedSuggestions'].set('f3', 'image');

            component['releaseRemovedFiles']([first, third]);
            await runDuplicateCheck([first, third]);

            const renamed = selected().find((f) => f.id === 'f3');
            expect(renamed?.currentName).toBe('image_2');
            expect(component['resolvedDuplicates'].has('f3')).toBe(false);
        });

        it('leaves a manually typed name alone', async () => {
            suggestName.mockImplementation((title: string) =>
                of({ suggestedTitle: title, suggestedFileName: `${title}.png` }),
            );
            const first = uploadFile({ id: 'f1', currentName: 'image' });
            const typed = {
                ...uploadFile({ id: 'f3', currentName: 'image_9' }),
                originalName: 'image',
                status: 'renamed',
            } as unknown as UploadFile;
            const selected = signal<UploadFile[]>([first, typed]);
            setPantry(component, { selectedFiles: selected });
            component['knownFileIds'] = new Set(['f1', 'f2', 'f3']);
            component['claimedStems'].set('f1', 'image.png');
            component['claimedStems'].set('f3', 'image_9.png');

            component['releaseRemovedFiles']([first, typed]);
            await runDuplicateCheck([first, typed]);

            expect(selected().find((f) => f.id === 'f3')?.currentName).toBe('image_9');
        });
    });

    describe('requesting to close the uploader', () => {
        it('[E1] shows the cancel-upload confirmation and does not close while uploading', () => {
            setPantry(component, {
                isUploading: () => true,
                hasFiles: () => true,
            });
            const closed = vi.fn().mockName('closed');
            component.closeUploader.subscribe(closed);

            component['requestClose']();

            expect(component['closeConfirmMode']()).toBe('cancel-upload');
            expect(closed).not.toHaveBeenCalled();
        });

        it('[E2] shows the discard confirmation when not uploading but files are selected', () => {
            setPantry(component, {
                isUploading: () => false,
                hasFiles: () => true,
            });

            component['requestClose']();

            expect(component['closeConfirmMode']()).toBe('discard');
        });

        it('[E3] closes immediately when not uploading and no files are selected', () => {
            setPantry(component, {
                isUploading: () => false,
                hasFiles: () => false,
            });
            const closed = vi.fn().mockName('closed');
            component.closeUploader.subscribe(closed);

            component['requestClose']();

            expect(component['closeConfirmMode']()).toBeNull();
            expect(closed).toHaveBeenCalled();
        });
    });

    describe('confirming the close', () => {
        it('[E4] cancels the upload and closes when the mode is cancel-upload', () => {
            const cancelUpload = vi.fn().mockName('cancelUpload');
            setPantry(component, { cancelUpload });
            component['closeConfirmMode'].set('cancel-upload');
            const closed = vi.fn().mockName('closed');
            component.closeUploader.subscribe(closed);

            component['onConfirmClose']();

            expect(cancelUpload).toHaveBeenCalled();
            expect(closed).toHaveBeenCalled();
            expect(component['closeConfirmMode']()).toBeNull();
        });

        it('[E5] closes without cancelling an upload when the mode is discard', () => {
            const cancelUpload = vi.fn().mockName('cancelUpload');
            setPantry(component, { cancelUpload });
            component['closeConfirmMode'].set('discard');
            const closed = vi.fn().mockName('closed');
            component.closeUploader.subscribe(closed);

            component['onConfirmClose']();

            expect(cancelUpload).not.toHaveBeenCalled();
            expect(closed).toHaveBeenCalled();
        });
    });

    describe('close confirmation copy', () => {
        it('[E6] is null when no close confirmation mode is set', () => {
            component['closeConfirmMode'].set(null);
            expect(component['closeConfirmCopy']()).toBeNull();
        });

        it("[E6] matches the discard mode's copy when set", () => {
            component['closeConfirmMode'].set('discard');
            expect(component['closeConfirmCopy']()).toEqual(
                expect.objectContaining({ title: 'Discard selected files?' }),
            );
        });

        it('[E21] falls back to the static cancel-upload copy when no file in the batch is unfinished', () => {
            setPantry(component, { selectedFiles: () => [] });
            component['activeBatchIds'].set([]);
            component['closeConfirmMode'].set('cancel-upload');

            expect(component['closeConfirmCopy']()).toEqual(
                expect.objectContaining({
                    message: 'If you close now, unfinished uploads will be discarded.',
                }),
            );
        });

        it('[E22] names the single unfinished file with singular phrasing', () => {
            setPantry(component, {
                selectedFiles: () => [
                    {
                        ...uploadFile({ id: 'f1', currentName: 'spider', extension: 'mp4' }),
                        status: 'uploading',
                    },
                ],
            });
            component['activeBatchIds'].set(['f1']);
            component['closeConfirmMode'].set('cancel-upload');

            expect(component['closeConfirmCopy']()?.message).toBe(
                "1 file is still uploading: spider.mp4. If you close now, it'll be discarded.",
            );
        });

        it('[E23] lists exactly two unfinished files joined with "and"', () => {
            setPantry(component, {
                selectedFiles: () => [
                    { ...uploadFile({ id: 'f1', currentName: 'spider' }), status: 'uploading' },
                    { ...uploadFile({ id: 'f2', currentName: 'image' }), status: 'pending' },
                ],
            });
            component['activeBatchIds'].set(['f1', 'f2']);
            component['closeConfirmMode'].set('cancel-upload');

            expect(component['closeConfirmCopy']()?.message).toBe(
                "2 files are still uploading: spider.png and image.png. If you close now, they'll be discarded.",
            );
        });

        it('[E24] lists the first two names plus a remaining count for three or more unfinished files', () => {
            setPantry(component, {
                selectedFiles: () => [
                    { ...uploadFile({ id: 'f1', currentName: 'spider' }), status: 'uploading' },
                    { ...uploadFile({ id: 'f2', currentName: 'image' }), status: 'uploading' },
                    { ...uploadFile({ id: 'f3', currentName: 'poster' }), status: 'pending' },
                ],
            });
            component['activeBatchIds'].set(['f1', 'f2', 'f3']);
            component['closeConfirmMode'].set('cancel-upload');

            expect(component['closeConfirmCopy']()?.message).toBe(
                "3 files are still uploading: spider.png, image.png and 1 more. If you close now, they'll be discarded.",
            );
        });

        it('[E25] ignores files outside the active batch or already settled', () => {
            setPantry(component, {
                selectedFiles: () => [
                    { ...uploadFile({ id: 'f1', currentName: 'spider' }), status: 'uploaded' },
                    { ...uploadFile({ id: 'f2', currentName: 'image' }), status: 'pending' },
                ],
            });
            component['activeBatchIds'].set(['f1', 'f2']);
            component['closeConfirmMode'].set('cancel-upload');

            expect(component['closeConfirmCopy']()?.message).toBe(
                "1 file is still uploading: image.png. If you close now, it'll be discarded.",
            );
        });
    });

    describe('several same-named files still pending together in one batch', () => {
        it("keeps each its own independent bumped suggestion, without reusing another pending sibling's suggestion", async () => {
            // A regression guard: nothing is "confirmed" yet for any of these three, so none
            // of them may short-circuit off of a sibling's still-pending suggestion — each
            // must independently bump past the last locally-claimed name.
            suggestName.mockImplementation((title: string) =>
                title.trim().toLowerCase() === 'spider'
                    ? of({ suggestedTitle: 'spider_2', suggestedFileName: 'spider_2.png' })
                    : of({ suggestedTitle: title, suggestedFileName: `${title}.png` }),
            );

            const files = [
                uploadFile({ id: 'f1', currentName: 'spider' }),
                uploadFile({ id: 'f2', currentName: 'spider' }),
                uploadFile({ id: 'f3', currentName: 'spider' }),
            ];
            await runDuplicateCheck(files);

            const suggested = files.map(
                (f) => component['resolvedDuplicates'].get(f.id)?.suggestedName,
            );
            expect(suggested).toEqual(['spider_2', 'spider_3', 'spider_4']);
            expect(new Set(suggested).size).toBe(3);
        });
    });
});
