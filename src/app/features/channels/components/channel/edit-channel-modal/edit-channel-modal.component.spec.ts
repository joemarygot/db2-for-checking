import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import type { MockedObject } from 'vitest';

import { ChannelResponse, ChannelService, FilestackUploadService } from '@core';
import { AiImageModalComponent } from '@shared';
import { GenreItem, GenreObject } from '../channels-list/channels-list.interfaces';

import { EditChannelModalComponent } from './edit-channel-modal.component';

/** Master genre list the host hands the modal. */
const GENRES: GenreObject[] = [
    { genreId: 'g-news', genreName: 'News', bgColor: '#eef2ff', textColor: '#1e293b' },
    { genreId: 'g-sports', genreName: 'Sports', bgColor: '#ecfdf5', textColor: '#1e293b' },
    { genreId: 'g-music', genreName: 'Music', bgColor: '#fef2f2', textColor: '#1e293b' },
];

/** Empty envelope for the patch spy — the modal only cares that the call succeeded. */
const patchResponse = { data: {} } as ChannelResponse;

/** Builds the channel under edit, carrying two resolved genres by default. */
const buildChannel = (overrides: Partial<GenreItem> = {}): GenreItem => ({
    id: 'ch-1',
    name: 'Morning Mix',
    genreName: 'News',
    genreObjects: [GENRES[0], GENRES[1]],
    type: 'video',
    src: 'https://cdn.example.com/morning-mix.png',
    duration: '00:30',
    metadata: {
        genre: 'g-news',
        description: 'Wake-up loop for lobby screens.',
        createdAt: '2026-01-05T00:00:00.000Z',
    },
    ...overrides,
});

describe('EditChannelModalComponent', () => {
    let component: EditChannelModalComponent;
    let fixture: ComponentFixture<EditChannelModalComponent>;
    let channelService: MockedObject<ChannelService>;
    let filestackService: MockedObject<FilestackUploadService>;

    /** Reads a node by its `data-testid`. */
    const query = (testId: string): HTMLElement | null =>
        fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

    /** The rendered Save control, reached through the pantry button wrapper. */
    const saveButton = (): HTMLButtonElement =>
        fixture.nativeElement.querySelector('.edit-channel__submit button') as HTMLButtonElement;

    /** The two controls on the discard-changes prompt, cancel first. */
    const unsavedButtons = (): NodeListOf<HTMLButtonElement> =>
        fixture.nativeElement.querySelectorAll(
            '[data-testid="confirmation-modal-actions"] button',
        );

    /**
     * Lets pending microtasks settle before re-rendering.
     *
     * @remarks
     * The save chain hops through the Filestack promise and the app runs zoneless, so
     * `whenStable` on its own does not cover a pending microtask queue.
     */
    const settle = async (): Promise<void> => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        fixture.detectChanges();
        await fixture.whenStable();
    };

    /**
     * Polls until `predicate` holds.
     *
     * @remarks
     * The save chain sits on a real `withMinimumDuration` floor, and zoneless rules out
     * `fakeAsync`/`tick`, so the wait is a real one.
     *
     * @param predicate - Condition being waited on.
     * @param timeoutMs - How long to keep polling before failing.
     * @returns void
     */
    const waitUntil = async (predicate: () => boolean, timeoutMs = 6000): Promise<void> => {
        const deadline = Date.now() + timeoutMs;

        while (!predicate()) {
            if (Date.now() > deadline) throw new Error('timed out waiting for the save to settle');
            await new Promise((resolve) => setTimeout(resolve, 25));
        }

        fixture.detectChanges();
        await fixture.whenStable();
    };

    /**
     * Binds a channel and opens the modal, letting the hydration effect run.
     *
     * @param channel - Channel to edit.
     * @returns void
     */
    const open = async (channel: GenreItem = buildChannel()): Promise<void> => {
        fixture.componentRef.setInput('genres', GENRES);
        fixture.componentRef.setInput('channel', channel);
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();
    };

    /**
     * Builds file bytes whose header identifies the given format, since the modal validates a
     * picked file by sniffing its magic numbers rather than trusting its name or MIME type.
     *
     * @param format - Header to write.
     * @param padTo - Total byte length, so a size ceiling can be exercised.
     * @returns The file's bytes.
     */
    const bytesFor = (format: 'png' | 'jpeg' | 'webp' | 'gif' | 'mp4', padTo = 32): Uint8Array => {
        const headers: Record<typeof format, number[]> = {
            png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
            jpeg: [0xff, 0xd8, 0xff, 0xe0],
            // "RIFF" ....  "WEBP"
            webp: [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50],
            gif: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
            // .... "ftypisom"
            mp4: [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d],
        };

        const bytes = new Uint8Array(Math.max(padTo, headers[format].length));
        bytes.set(headers[format]);
        return bytes;
    };

    /**
     * Drives the thumbnail change handler with a picked file. `input.files` is read-only in a
     * browser and cannot be assigned, so the event target is stood in for.
     *
     * @param name - File name.
     * @param type - Reported MIME type.
     * @param content - File bytes; defaults to a valid PNG header.
     * @returns The file handed to the component.
     */
    const pick = async (
        name: string,
        type: string,
        content: Uint8Array = bytesFor('png'),
    ): Promise<File> => {
        const file = new File([content as BlobPart], name, { type });
        const target = { files: [file], value: name } as unknown as HTMLInputElement;

        component.onThumbnailSelected({ target } as unknown as Event);
        // Twice: the handler sniffs the file's bytes, so the result lands a task after the pick.
        await settle();
        await settle();

        return file;
    };

    beforeEach(async () => {
        channelService = {
            editChannel: vi.fn().mockName('ChannelService.editChannel'),
        } as unknown as MockedObject<ChannelService>;
        channelService.editChannel.mockReturnValue(of(patchResponse));

        filestackService = {
            uploadFile: vi.fn().mockName('FilestackUploadService.uploadFile'),
        } as unknown as MockedObject<FilestackUploadService>;
        filestackService.uploadFile.mockResolvedValue({
            cdnUrl: 'https://cdn.filestack.com/new-thumb.png',
            s3Url: 'https://s3.example.com/new-thumb.png',
        });

        await TestBed.configureTestingModule({
            imports: [EditChannelModalComponent],
            providers: [
                {
                    provide: ChannelService,
                    useValue: channelService,
                },
                {
                    provide: FilestackUploadService,
                    useValue: filestackService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(EditChannelModalComponent);
        fixture.componentRef.setInput('isVisible', false);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('hydration', () => {
        it('prefills the form from the bound channel when the modal opens', async () => {
            await open();

            expect(component.channelName()).toBe('Morning Mix');
            expect(component.description()).toBe('Wake-up loop for lobby screens.');
            expect(component.thumbnailPreview()).toBe('https://cdn.example.com/morning-mix.png');
            expect(component.selectedGenres()).toEqual([
                { label: 'News', value: 'g-news' },
                { label: 'Sports', value: 'g-sports' },
            ]);
        });

        it('leaves the form empty while the modal is closed', async () => {
            fixture.componentRef.setInput('genres', GENRES);
            fixture.componentRef.setInput('channel', buildChannel());
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.channelName()).toBe('');
            expect(component.selectedGenres()).toEqual([]);
        });

        it('prefers genreObjects over the single id on metadata', async () => {
            await open(
                buildChannel({
                    metadata: {
                        genre: 'g-music',
                        description: 'Wake-up loop for lobby screens.',
                        createdAt: '2026-01-05T00:00:00.000Z',
                    },
                }),
            );

            expect(component.selectedGenres().map((option) => option.value)).toEqual([
                'g-news',
                'g-sports',
            ]);
        });

        it('drops genre objects that carry no id', async () => {
            await open(
                buildChannel({
                    genreObjects: [
                        { genreId: '', genreName: 'Nameless', bgColor: '#fff', textColor: '#000' },
                        GENRES[2],
                    ],
                }),
            );

            expect(component.selectedGenres()).toEqual([{ label: 'Music', value: 'g-music' }]);
        });

        it('falls back to the metadata genre id, named from the master list', async () => {
            const channel = buildChannel({ genreObjects: [] });
            channel.metadata.genre = 'g-sports';

            await open(channel);

            expect(component.selectedGenres()).toEqual([{ label: 'Sports', value: 'g-sports' }]);
        });

        it('shows a bare genre id when the master list cannot name it', async () => {
            const channel = buildChannel({ genreObjects: [] });
            channel.metadata.genre = 'g-unlisted';

            await open(channel);

            expect(component.selectedGenres()).toEqual([
                { label: 'g-unlisted', value: 'g-unlisted' },
            ]);
        });

        it('treats the em dash placeholder as no genre at all', async () => {
            const channel = buildChannel({ genreObjects: [] });
            channel.metadata.genre = '—';

            await open(channel);

            expect(component.selectedGenres()).toEqual([]);
        });

        it('keeps live edits when the host re-emits the same channel', async () => {
            await open();
            component.channelName.set('Evening Mix');

            fixture.componentRef.setInput('channel', buildChannel());
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.channelName()).toBe('Evening Mix');
        });

        it('re-hydrates when a different channel is opened', async () => {
            await open();
            component.channelName.set('Evening Mix');

            fixture.componentRef.setInput(
                'channel',
                buildChannel({ id: 'ch-2', name: 'Lobby TV' }),
            );
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.channelName()).toBe('Lobby TV');
        });

        it('re-hydrates the same channel after a close and reopen', async () => {
            await open();
            component.channelName.set('Evening Mix');

            fixture.componentRef.setInput('isVisible', false);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.channelName()).toBe('Morning Mix');
        });
    });

    describe('genre picker', () => {
        it('offers the whole master list as picker rows', async () => {
            await open();

            expect(component.genreOptions()).toEqual([
                { label: 'News', value: 'g-news' },
                { label: 'Sports', value: 'g-sports' },
                { label: 'Music', value: 'g-music' },
            ]);
        });

        it("pre-populates the picker with the channel's selected genre ids", async () => {
            await open();

            expect(component.selectedGenreIds()).toEqual(['g-news', 'g-sports']);
        });

        it('leaves the picker empty for a channel with no genre', async () => {
            const channel = buildChannel({ genreObjects: [] });
            channel.metadata.genre = '—';

            await open(channel);

            expect(component.selectedGenreIds()).toEqual([]);
        });

        it('resolves emitted ids back into full option rows on selection change', async () => {
            await open();

            component.onGenreSelectionChange({ value: ['g-music'] });

            expect(component.selectedGenres()).toEqual([{ label: 'Music', value: 'g-music' }]);
        });
    });

    describe('dirty tracking', () => {
        it('opens clean, with Save disabled', async () => {
            await open();

            expect(component.isDirty()).toBe(false);
            expect(component.canSave()).toBe(false);
            expect(saveButton().disabled).toBe(true);
        });

        it('enables Save once the name changes', async () => {
            await open();

            component.channelName.set('Evening Mix');
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.canSave()).toBe(true);
            expect(saveButton().disabled).toBe(false);
        });

        it('keeps Save disabled when the name is blanked out', async () => {
            await open();

            component.channelName.set('   ');
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.isDirty()).toBe(true);
            expect(component.canSave()).toBe(false);
        });

        it('ignores surrounding whitespace on the name and description', async () => {
            await open();

            component.channelName.set('  Morning Mix  ');
            component.description.set('  Wake-up loop for lobby screens.  ');

            expect(component.isDirty()).toBe(false);
        });

        it('does not read a reordered genre selection as a change', async () => {
            await open();

            component.selectedGenres.set([
                { label: 'Sports', value: 'g-sports' },
                { label: 'News', value: 'g-news' },
            ]);

            expect(component.isDirty()).toBe(false);
        });

        it('reads an added genre as a change', async () => {
            await open();

            component.selectedGenres.set([
                ...component.selectedGenres(),
                { label: 'Music', value: 'g-music' },
            ]);

            expect(component.isDirty()).toBe(true);
        });

        it('reads a removed genre as a change', async () => {
            await open();

            component.selectedGenres.set([{ label: 'News', value: 'g-news' }]);

            expect(component.isDirty()).toBe(true);
        });

        it('reads a picked thumbnail as a change on its own', async () => {
            await open();

            await pick('cover.png', 'image/png');

            expect(component.isDirty()).toBe(true);
            expect(component.canSave()).toBe(true);
        });
    });

    describe('thumbnail picker', () => {
        it('offers only the image types Filestack is handed', async () => {
            await open();

            const accept =
                (query('edit-channel-thumbnail-input') as HTMLInputElement).getAttribute(
                    'accept',
                ) ?? '';

            expect(accept).toContain('image/png');
            expect(accept).toContain('image/jpeg');
            expect(accept).not.toContain('image/webp');
            expect(accept).not.toContain('image/gif');
            expect(accept).not.toContain('image/*');
        });

        it('opens the file picker from the upload button', async () => {
            await open();
            const fileInput = query('edit-channel-thumbnail-input') as HTMLInputElement;
            const pickerSpy = vi.spyOn(fileInput, 'click').mockReturnValue(undefined);

            (query('edit-channel-upload-thumbnail-btn') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(pickerSpy).toHaveBeenCalled();
        });

        it('opens the AI generation modal from the generate button', async () => {
            await open();

            const aiModal = fixture.debugElement.query(By.directive(AiImageModalComponent))
                .componentInstance as AiImageModalComponent;
            const openSpy = vi.spyOn(aiModal, 'open').mockReturnValue(undefined);

            (query('edit-channel-generate-thumbnail-btn') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(openSpy).toHaveBeenCalled();
        });

        it('stages a generated image as the pending thumbnail', async () => {
            await open();

            const generatedUrl = URL.createObjectURL(
                new Blob(['generated-bytes'], { type: 'image/png' }),
            );
            component.onAiImageGenerated({ url: generatedUrl, filename: 'ai-generated-1.png' });
            await waitUntil(() => component.isDirty());

            expect(component.thumbnailPreview()).toMatch(/^blob:/);
            expect(component.thumbnailError()).toBeNull();
            expect(component.isDirty()).toBe(true);
        });

        it('uploads a generated thumbnail on save', async () => {
            await open();

            const generatedUrl = URL.createObjectURL(
                new Blob(['generated-bytes'], { type: 'image/png' }),
            );
            component.onAiImageGenerated({ url: generatedUrl, filename: 'ai-generated-1.png' });
            await waitUntil(() => component.isDirty());

            component.onSave();
            await waitUntil(() => vi.mocked(channelService.editChannel).mock.calls.length > 0);

            expect(filestackService.uploadFile).toHaveBeenCalled();
            expect(vi.mocked(channelService.editChannel).mock.lastCall?.[1]).toEqual(
                expect.objectContaining({
                    thumbnailUrl: 'https://cdn.filestack.com/new-thumb.png',
                }),
            );
        });

        it('previews an accepted file from a local blob url', async () => {
            await open();

            await pick('cover.png', 'image/png');

            expect(component.thumbnailPreview()).toMatch(/^blob:/);
            expect(component.thumbnailError()).toBeNull();
            expect(query('edit-channel-thumbnail-error')).toBeNull();
        });

        it('rejects an unsupported type and keeps the current thumbnail', async () => {
            await open();

            await pick('spin.gif', 'image/gif');

            expect(component.thumbnailPreview()).toBe('https://cdn.example.com/morning-mix.png');
            expect(component.isDirty()).toBe(false);
            expect(query('edit-channel-thumbnail-error')?.textContent).toContain('PNG or JPG');
        });

        it('clears the rejection once an accepted file is picked', async () => {
            await open();
            await pick('spin.gif', 'image/gif');
            expect(component.thumbnailError()).not.toBeNull();

            await pick('cover.jpg', 'image/jpeg', bytesFor('jpeg'));

            expect(component.thumbnailError()).toBeNull();
        });

        it('rejects a webp, which is no longer an accepted thumbnail format', async () => {
            await open();

            await pick('cover.webp', 'image/webp', bytesFor('webp'));

            expect(component.isDirty()).toBe(false);
            expect(component.thumbnailError()).toContain('PNG or JPG');
        });

        it('rejects a gif renamed to .png, which reports image/png', async () => {
            await open();

            await pick('spin.png', 'image/png', bytesFor('gif'));

            expect(component.isDirty()).toBe(false);
            expect(component.thumbnailPreview()).toBe('https://cdn.example.com/morning-mix.png');
            expect(query('edit-channel-thumbnail-error')?.textContent).toContain('Animated images');
        });

        it('rejects a video renamed to .jpg, which reports image/jpeg', async () => {
            await open();

            await pick('clip.jpg', 'image/jpeg', bytesFor('mp4'));

            expect(component.isDirty()).toBe(false);
            expect(query('edit-channel-thumbnail-error')?.textContent).toContain('PNG or JPG');
        });

        it('rejects an image over the 10MB ceiling', async () => {
            await open();

            await pick('huge.png', 'image/png', bytesFor('png', 10 * 1024 * 1024 + 1));

            expect(component.isDirty()).toBe(false);
            expect(query('edit-channel-thumbnail-error')?.textContent).toContain('10MB');
        });

        it('revokes the previous blob url when the preview is replaced', async () => {
            await open();
            await pick('first.png', 'image/png');
            const firstUrl = component.thumbnailPreview();
            const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

            await pick('second.png', 'image/png');

            expect(revokeSpy).toHaveBeenCalledWith(firstUrl);
            expect(component.thumbnailPreview()).not.toBe(firstUrl);
        });

        it('revokes the held blob url when the modal is torn down mid-edit', async () => {
            await open();
            await pick('cover.png', 'image/png');
            const previewUrl = component.thumbnailPreview();
            const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

            fixture.destroy();

            expect(revokeSpy).toHaveBeenCalledWith(previewUrl);
        });

        it('falls back to the shared default when a thumbnail url fails to load', async () => {
            await open();
            const image = { src: 'https://cdn.example.com/gone.png' } as HTMLImageElement;

            component.onThumbnailError({ target: image } as unknown as Event);

            expect(image.src).toBe(component.defaultThumbnail);
        });

        it('leaves the default thumbnail alone, which would otherwise loop the handler', async () => {
            await open();
            let src = component.defaultThumbnail;
            let assignments = 0;
            const image = {
                get src(): string {
                    return src;
                },
                set src(value: string) {
                    src = value;
                    assignments++;
                },
            } as HTMLImageElement;

            component.onThumbnailError({ target: image } as unknown as Event);

            expect(assignments).toBe(0);
        });
    });

    describe('save', () => {
        it('does nothing while there is nothing to save', async () => {
            await open();

            component.onSave();
            await settle();

            expect(channelService.editChannel).not.toHaveBeenCalled();
            expect(filestackService.uploadFile).not.toHaveBeenCalled();
        });

        it('patches only the fields that changed', async () => {
            await open();
            component.channelName.set('Evening Mix');

            component.onSave();
            await settle();

            expect(channelService.editChannel).toHaveBeenCalledTimes(1);

            expect(channelService.editChannel).toHaveBeenCalledWith('ch-1', {
                channelName: 'Evening Mix',
            });
        });

        it('patches the description on its own', async () => {
            await open();
            component.description.set('Evening loop for lobby screens.');

            component.onSave();
            await settle();

            expect(channelService.editChannel).toHaveBeenCalledTimes(1);

            expect(channelService.editChannel).toHaveBeenCalledWith('ch-1', {
                description: 'Evening loop for lobby screens.',
            });
        });

        it('sends the whole genre selection, not just the added one', async () => {
            await open();
            component.selectedGenres.set([
                { label: 'News', value: 'g-news' },
                { label: 'Sports', value: 'g-sports' },
                { label: 'Music', value: 'g-music' },
            ]);

            component.onSave();
            await settle();

            expect(channelService.editChannel).toHaveBeenCalledTimes(1);

            expect(channelService.editChannel).toHaveBeenCalledWith('ch-1', {
                genreIds: ['g-news', 'g-sports', 'g-music'],
            });
        });

        it('uploads a picked thumbnail and patches the returned cdn url', async () => {
            await open();
            const file = await pick('cover.png', 'image/png');

            component.onSave();
            await settle();

            expect(filestackService.uploadFile).toHaveBeenCalledTimes(1);

            expect(filestackService.uploadFile).toHaveBeenCalledWith(file);
            expect(channelService.editChannel).toHaveBeenCalledTimes(1);
            expect(channelService.editChannel).toHaveBeenCalledWith('ch-1', {
                thumbnailUrl: 'https://cdn.filestack.com/new-thumb.png',
            });
        });

        it('holds the patch until the upload has stored the image', async () => {
            await open();
            await pick('cover.png', 'image/png');
            let resolveUpload!: (urls: { cdnUrl: string; s3Url: string }) => void;
            filestackService.uploadFile.mockReturnValue(
                new Promise((resolve) => (resolveUpload = resolve)),
            );

            component.onSave();
            await settle();
            expect(channelService.editChannel).not.toHaveBeenCalled();

            resolveUpload({
                cdnUrl: 'https://cdn.filestack.com/late-thumb.png',
                s3Url: 'https://s3.example.com/late-thumb.png',
            });
            await settle();

            expect(channelService.editChannel).toHaveBeenCalledTimes(1);

            expect(channelService.editChannel).toHaveBeenCalledWith('ch-1', {
                thumbnailUrl: 'https://cdn.filestack.com/late-thumb.png',
            });
        });

        it('never patches against an image that failed to store', async () => {
            vi.spyOn(console, 'error').mockReturnValue(undefined);
            await open();
            await pick('cover.png', 'image/png');
            filestackService.uploadFile.mockRejectedValue(
                new Error('filestack rejected the upload'),
            );

            component.onSave();
            await waitUntil(() => component.saveError() !== null);

            expect(channelService.editChannel).not.toHaveBeenCalled();
            expect(component.saveError()).toContain('Morning Mix');
        }, 10000);

        it('blocks a second save while one is in flight', async () => {
            await open();
            component.channelName.set('Evening Mix');

            component.onSave();
            await settle();
            component.onSave();
            await settle();

            expect(channelService.editChannel).toHaveBeenCalledTimes(1);
        });

        it('keeps the progress modal up for the whole save', async () => {
            await open();
            component.channelName.set('Evening Mix');

            component.onSave();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.isSaving()).toBe(true);
            expect(query('saving-modal')).toBeTruthy();
            expect(saveButton().disabled).toBe(true);
            expect(saveButton().textContent?.trim()).toBe('Saving...');
        });

        it('hands off to the host once the patch lands', async () => {
            await open();
            component.channelName.set('Evening Mix');
            let emitted = 0;
            component.channelUpdated.subscribe(() => emitted++);

            component.onSave();
            await waitUntil(() => !component.isSaving());

            expect(emitted).toBe(1);
            expect(component.saveError()).toBeNull();
            expect(query('saving-modal')).toBeNull();
        }, 10000);

        it('surfaces a failed patch and keeps the host out of it', async () => {
            vi.spyOn(console, 'error').mockReturnValue(undefined);
            await open();
            component.channelName.set('Evening Mix');
            channelService.editChannel.mockReturnValue(throwError(() => new Error('patch failed')));
            let emitted = 0;
            component.channelUpdated.subscribe(() => emitted++);

            component.onSave();
            await waitUntil(() => component.saveError() !== null);

            expect(emitted).toBe(0);
            expect(component.isSaving()).toBe(false);
            expect(query('edit-channel-save-error')?.textContent).toContain(
                'Failed to update Morning Mix',
            );
        }, 10000);

        it('clears a previous failure when the save is retried', async () => {
            vi.spyOn(console, 'error').mockReturnValue(undefined);
            await open();
            component.channelName.set('Evening Mix');
            channelService.editChannel.mockReturnValue(throwError(() => new Error('patch failed')));

            component.onSave();
            await waitUntil(() => component.saveError() !== null);
            channelService.editChannel.mockReturnValue(of(patchResponse));

            component.onSave();
            fixture.detectChanges();

            expect(component.saveError()).toBeNull();
        }, 10000);
    });

    describe('dismissal', () => {
        it('closes straight away when nothing has changed', async () => {
            await open();
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            component.onRequestClose();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(1);
            expect(component.showUnsavedModal()).toBe(false);
            expect(query('confirmation-modal')).toBeNull();
        });

        it('prompts instead of closing when there is unsaved work', async () => {
            await open();
            component.channelName.set('Evening Mix');
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            component.onRequestClose();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(0);
            expect(query('confirmation-modal')).toBeTruthy();
        });

        it('closes from the prompt when the edits are discarded', async () => {
            await open();
            component.channelName.set('Evening Mix');
            component.onRequestClose();
            fixture.detectChanges();
            await fixture.whenStable();
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            unsavedButtons()[1].click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(1);
            expect(query('confirmation-modal')).toBeNull();
        });

        it('stays open when the prompt is dismissed to keep editing', async () => {
            await open();
            component.channelName.set('Evening Mix');
            component.onRequestClose();
            fixture.detectChanges();
            await fixture.whenStable();
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            unsavedButtons()[0].click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(0);
            expect(query('confirmation-modal')).toBeNull();
            expect(component.channelName()).toBe('Evening Mix');
        });

        it('refuses to close mid-save, so a half-written channel cannot be abandoned', async () => {
            await open();
            component.channelName.set('Evening Mix');
            component.onSave();
            await settle();
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            component.onRequestClose();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(0);
            expect(query('confirmation-modal')).toBeNull();
        });

        it('closes from the header dismiss control', async () => {
            await open();
            let emitted = 0;
            component.modalClose.subscribe(() => emitted++);

            (query('modal-close') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(emitted).toBe(1);
        });

        it('releases a held blob url when the edits are discarded', async () => {
            await open();
            await pick('cover.png', 'image/png');
            const previewUrl = component.thumbnailPreview();
            const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

            component.onUnsavedDecision(true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(revokeSpy).toHaveBeenCalledWith(previewUrl);
        });
    });
});
