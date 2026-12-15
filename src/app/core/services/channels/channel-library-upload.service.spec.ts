import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { UploadFile } from '@ntv360/component-pantry';
import { Subject } from 'rxjs';
import type { Mock } from 'vitest';

import { AuthService } from '../auth/auth.service';
import { EnvironmentService } from '../environment/environment.service';
import { FilestackUploadService } from '../filestack/filestack.service';
import { ChannelLibraryUploadService } from './channel-library-upload.service';
import { ChannelLibraryService } from './channel-library.service';

/** Callbacks the service hands to `FilestackUploadService.uploadFiles` */
interface TransferCallbacks {
    onProgress: (fileId: string, percent: number) => void;
    onSuccess: (fileId: string, url: string, s3Url?: string, ...rest: unknown[]) => void;
    onError: (fileId: string, error: string) => void;
}

const file = (id: string, name: string): UploadFile =>
    ({
        id,
        file: new File([''], `${name}.mp4`),
        currentName: name,
        extension: 'mp4',
        mimeType: 'video/mp4',
        size: 1000,
    }) as unknown as UploadFile;

const MEDIA = { thumbnail: '', isConverted: true, metadata: {}, isVideo: true, duration: 1 };

describe('ChannelLibraryUploadService', () => {
    let service: ChannelLibraryUploadService;
    let uploadFiles: Mock;
    let createContent: Mock;
    let navigateByUrl: Mock;
    let saves: Subject<{ data: { url: string } }>[];
    let transfer: TransferCallbacks;

    beforeEach(() => {
        saves = [];
        uploadFiles = vi.fn((_files, _config, onProgress, onSuccess, onError) => {
            transfer = { onProgress, onSuccess, onError };
            return Promise.resolve();
        });
        createContent = vi.fn(() => {
            const save = new Subject<{ data: { url: string } }>();
            saves.push(save);
            return save.asObservable();
        });
        navigateByUrl = vi.fn().mockResolvedValue(true);

        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                { provide: FilestackUploadService, useValue: { uploadFiles } },
                { provide: ChannelLibraryService, useValue: { createContent } },
                {
                    provide: AuthService,
                    useValue: { getUserTraits: () => ({ data: { userId: 'user-1' } }) },
                },
                { provide: EnvironmentService, useValue: { config: { filestack: {} } } },
                { provide: Router, useValue: { navigateByUrl, url: '/dashboard' } },
            ],
        });
        service = TestBed.inject(ChannelLibraryUploadService);
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    });

    const finishSave = (index: number): void => {
        saves[index].next({ data: { url: 'https://cdn/file.mp4' } });
        saves[index].complete();
        TestBed.tick();
    };

    it('opens an empty uploader whose card says nothing is selected', () => {
        service.openUploader();

        expect(service.view()).toBe('modal');
        expect(service.phase()).toBe('empty');
        expect(service.card().detail).toBe('No files selected yet');
    });

    it('minimizes without asking and reopens the same session', () => {
        service.openUploader();
        service.reportSelection(['a.mp4', 'b.mp4']);
        const key = service.sessionKey();

        service.minimizeUploader();
        expect(service.view()).toBe('dock');
        expect(service.card().title).toBe('2 files ready to upload');

        service.openUploader();
        expect(service.view()).toBe('modal');
        expect(service.sessionKey()).toBe(key);
    });

    it('walks the card through uploading, saving and done', () => {
        service.openUploader();
        service.startUploads([file('f1', 'clip')], {
            onProgress: vi.fn(),
            onSaved: vi.fn(),
            onError: vi.fn(),
        });

        expect(service.phase()).toBe('uploading');
        transfer.onProgress('f1', 40);
        expect(service.card()).toMatchObject({ tone: 'busy', percent: 40, action: 'cancel' });

        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);
        expect(service.phase()).toBe('saving');
        expect(service.card()).toMatchObject({ isIndeterminate: true });

        finishSave(0);
        expect(service.phase()).toBe('done');
        expect(service.card()).toMatchObject({
            tone: 'ok',
            title: '1 file uploaded',
            action: null,
            canRestore: false,
        });
        expect(service.card().detail).toContain('Added to Channel Library at');
    });

    it('[E1] isSessionBusy is true while uploading and false once the batch settles', () => {
        service.openUploader();
        service.startUploads([file('f1', 'clip')], {
            onProgress: vi.fn(),
            onSaved: vi.fn(),
            onError: vi.fn(),
        });

        expect(service.isSessionBusy()).toBe(true);

        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);
        finishSave(0);

        expect(service.isSessionBusy()).toBe(false);
    });

    it('[E2] clearFinishedBatch resets the session without navigating', () => {
        service.openUploader();
        service.startUploads([file('f1', 'clip')], {
            onProgress: vi.fn(),
            onSaved: vi.fn(),
            onError: vi.fn(),
        });
        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);
        finishSave(0);
        expect(service.phase()).toBe('done');

        service.clearFinishedBatch();

        expect(service.phase()).toBe('empty');
        expect(service.view()).toBe('modal');
        expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('reports a partial upload and retries only the failed file', () => {
        service.openUploader();
        service.startUploads([file('f1', 'one'), file('f2', 'two')]);
        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);
        finishSave(0);
        transfer.onError('f2', 'boom');

        expect(service.phase()).toBe('partial');
        expect(service.card()).toMatchObject({
            tone: 'warn',
            title: '1 of 2 files uploaded',
            detail: 'two didn’t upload.',
            action: 'retry',
        });

        service.retryFailed();
        expect(service.phase()).toBe('uploading');
        expect(uploadFiles).toHaveBeenCalledTimes(2);
    });

    it('keeps a cancelled card after the uploader closes, until it is dismissed', () => {
        service.openUploader();
        service.startUploads([file('f1', 'one')]);
        service.markCancelled({ kept: 1, total: 2 });

        expect(service.isUploaderMounted()).toBe(false);
        service.onUploaderClosed();
        expect(service.view()).toBe('dock');
        expect(service.card()).toMatchObject({ canRestore: false, action: null });
        expect(service.card().detail).toContain('1 of 2 files finished before you cancelled');

        service.requestClose();
        expect(service.view()).toBe('none');
    });

    it('starts a new session from Upload Content once the last upload is done', () => {
        service.openUploader();
        service.startUploads([file('f1', 'one')]);
        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);
        finishSave(0);
        service.minimizeUploader();
        const key = service.sessionKey();

        service.openUploader();

        expect(service.sessionKey()).not.toBe(key);
        expect(service.phase()).toBe('empty');
    });

    it('asks the uploader to close instead of closing a mounted session directly', () => {
        service.openUploader();
        const before = service.closeRequest();

        service.requestClose();

        expect(service.closeRequest()).toBe(before + 1);
        expect(service.view()).toBe('modal');
    });

    it('reopens the uploader from the toast back on the Channel Library page', () => {
        service.openUploader();
        service.minimizeUploader();

        service.restoreUploader();

        expect(service.view()).toBe('modal');
        expect(navigateByUrl).toHaveBeenCalledWith('/channel-library');
    });

    it('keeps createContent wired to the content-record save', () => {
        service.startUploads([file('f1', 'clip')]);
        transfer.onSuccess('f1', 'url', 's3', 'uuid', false, 'handle', MEDIA);

        expect(createContent).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'clip', fileName: 'clip.mp4', url: 's3' }),
        );
    });
});
