import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { TemplatesService } from '@core';

import { CreateTemplateDialogComponent } from './create-template-dialog.component';

describe('CreateTemplateDialogComponent', () => {
    let fixture: ComponentFixture<CreateTemplateDialogComponent>;
    let cmp: CreateTemplateDialogComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateTemplateDialogComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: TemplatesService,
                    useValue: { getAll: vi.fn().mockReturnValue(of([])) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateTemplateDialogComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('[E1] stops the page scrolling when the wheel turns outside the dialog panel', () => {
        const backdrop: HTMLElement = fixture.nativeElement.querySelector(
            '[data-testid="create-template-dialog"]',
        );
        const preventDefault = vi.fn();

        cmp.onBackdropWheel({ target: backdrop, preventDefault } as unknown as WheelEvent);

        expect(preventDefault).toHaveBeenCalled();
    });

    it('[E1] lets the wheel scroll normally inside the dialog panel', () => {
        const panel: HTMLElement = fixture.nativeElement.querySelector('.create-dialog__panel');
        const preventDefault = vi.fn();

        cmp.onBackdropWheel({ target: panel, preventDefault } as unknown as WheelEvent);

        expect(preventDefault).not.toHaveBeenCalled();
    });
});
