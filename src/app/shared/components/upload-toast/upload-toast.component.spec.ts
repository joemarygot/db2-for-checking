import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChannelLibraryUploadCard } from '@core/services/channels/channel-library-upload.interfaces';

import { UploadToastComponent } from './upload-toast.component';

const card = (overrides: Partial<ChannelLibraryUploadCard> = {}): ChannelLibraryUploadCard => ({
    phase: 'uploading',
    tone: 'busy',
    title: 'Uploading 4 files',
    detail: '2 of 4 done',
    percent: 45,
    isIndeterminate: false,
    action: 'cancel',
    canRestore: true,
    ...overrides,
});

describe('UploadToastComponent', () => {
    let fixture: ComponentFixture<UploadToastComponent>;
    let el: HTMLElement;

    const render = async (value: ChannelLibraryUploadCard): Promise<void> => {
        fixture.componentRef.setInput('card', value);
        await fixture.whenStable();
        fixture.detectChanges();
    };
    const byId = (id: string): HTMLElement | null => el.querySelector(`[data-testid="${id}"]`);

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [UploadToastComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();
        fixture = TestBed.createComponent(UploadToastComponent);
        el = fixture.nativeElement;
    });

    it('shows the step message, progress and the Cancel Upload button while uploading', async () => {
        await render(card());

        expect(byId('upload-toast-title')?.textContent).toContain('Uploading 4 files');
        expect(byId('upload-toast-detail')?.textContent).toContain('2 of 4 done');
        expect(byId('upload-toast-percent')?.textContent).toContain('45%');
        expect(byId('upload-toast-cancel')?.textContent).toContain('Cancel Upload');
    });

    it('reopens the uploader from the card and from its expand button', async () => {
        await render(card());
        const restore = vi.fn();
        fixture.componentInstance.restore.subscribe(restore);

        byId('upload-toast-main')?.click();
        byId('upload-toast-restore')?.click();

        expect(restore).toHaveBeenCalledTimes(2);
    });

    it('reopens the uploader from anywhere on the card while uploading', async () => {
        await render(card());
        const restore = vi.fn();
        fixture.componentInstance.restore.subscribe(restore);

        byId('upload-toast')?.click();
        byId('upload-toast-progress')?.click();
        byId('upload-toast-icon')?.click();

        expect(restore).toHaveBeenCalledTimes(3);
    });

    it('emits close and the card action without reopening the uploader', async () => {
        await render(card({ phase: 'partial', tone: 'warn', action: 'retry', percent: null }));
        const dismiss = vi.fn();
        const action = vi.fn();
        const restore = vi.fn();
        fixture.componentInstance.dismiss.subscribe(dismiss);
        fixture.componentInstance.action.subscribe(action);
        fixture.componentInstance.restore.subscribe(restore);

        byId('upload-toast-close')?.click();
        byId('upload-toast-retry')?.click();

        expect(dismiss).toHaveBeenCalled();
        expect(action).toHaveBeenCalledWith('retry');
        expect(restore).not.toHaveBeenCalled();
        expect(byId('upload-toast-progress')).toBeNull();
    });

    it('shows no action button once the upload is done', async () => {
        await render(card({ phase: 'done', tone: 'ok', action: null, percent: null }));

        expect(byId('upload-toast-actions')).toBeNull();
    });

    it('has no expand button when the step cannot be reopened', async () => {
        await render(card({ phase: 'cancelled', tone: 'idle', canRestore: false, action: null }));
        const restore = vi.fn();
        fixture.componentInstance.restore.subscribe(restore);

        byId('upload-toast')?.click();

        expect(byId('upload-toast-restore')).toBeNull();
        expect(restore).not.toHaveBeenCalled();
    });

    describe('icon() per tone and phase', () => {
        it('[E1] shows the close icon when cancelled', async () => {
            await render(card({ phase: 'cancelled', tone: 'idle' }));
            expect((fixture.componentInstance as any).icon()).toBe('close');
        });

        it('[E1] shows the check icon when the tone is ok', async () => {
            await render(card({ phase: 'done', tone: 'ok', action: null, percent: null }));
            expect((fixture.componentInstance as any).icon()).toBe('check');
        });

        it('[E1] shows the warning icon when the tone is warn or err', async () => {
            await render(card({ tone: 'warn', action: 'retry' }));
            expect((fixture.componentInstance as any).icon()).toBe('warning');

            await render(card({ tone: 'err', action: 'retry' }));
            expect((fixture.componentInstance as any).icon()).toBe('warning');
        });

        it('[E1] falls back to the upload icon otherwise', async () => {
            await render(card({ tone: 'busy' }));
            expect((fixture.componentInstance as any).icon()).toBe('upload');
        });
    });

    describe('ringOffset()', () => {
        it('[E2] is a fixed 72%-full offset when indeterminate', async () => {
            await render(card({ isIndeterminate: true, percent: null }));
            const cmp = fixture.componentInstance as any;
            expect(cmp.ringOffset()).toBeCloseTo(cmp.ringCircumference * 0.72);
        });

        it('[E2] scales by percent when not indeterminate', async () => {
            await render(card({ isIndeterminate: false, percent: 25 }));
            const cmp = fixture.componentInstance as any;
            expect(cmp.ringOffset()).toBeCloseTo(cmp.ringCircumference * 0.75);
        });
    });

    it('[E3] renders no actions block when the card has no action', async () => {
        await render(card({ action: null }));
        expect(byId('upload-toast-actions')).toBeNull();
    });
});
