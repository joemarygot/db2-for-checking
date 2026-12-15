import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EnvironmentService } from '@core';

import { SelectContentComponent } from './select-content.component';

describe('SelectContentComponent', () => {
    let component: SelectContentComponent;
    let fixture: ComponentFixture<SelectContentComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectContentComponent],
            providers: [
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-api-key' } } },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SelectContentComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('[NTV-562 E13] gives an image tile a resized thumbnail and keeps the original url', () => {
        const original =
            'https://n-compass-filestack.s3.us-east-2.amazonaws.com/XnKzt1n8QnGCCsEfp7Wh_Quote.png';

        const [item] = (component as any).mapContentsToThumbnails([
            {
                contentId: 'c-1',
                title: 'Quote',
                fileName: 'Quote.png',
                fileType: 'image/png',
                url: original,
                thumbnail: original,
                duration: 0,
                isConverted: true,
                metadata: null,
                createdAt: '2026-11-19T02:58:45.791Z',
            },
        ]);

        expect(item.thumbnail).toBe(
            `/api/media/thumbnail?src=${encodeURIComponent(original)}&w=400`,
        );
        expect(item.metadata.thumbnail).toBe(item.thumbnail);
        expect(item.url).toContain('XnKzt1n8QnGCCsEfp7Wh_Quote.png');
    });
});
