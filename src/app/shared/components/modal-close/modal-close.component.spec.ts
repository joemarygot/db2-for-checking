import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModalCloseComponent } from './modal-close.component';

describe('ModalCloseComponent', () => {
    let fixture: ComponentFixture<ModalCloseComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [ModalCloseComponent] }).compileComponents();
        fixture = TestBed.createComponent(ModalCloseComponent);
        fixture.detectChanges();
    });

    it('emits closed when the X is clicked', () => {
        let emitted = 0;
        fixture.componentInstance.closed.subscribe(() => emitted++);

        (fixture.nativeElement.querySelector('[data-testid="modal-close"]') as HTMLElement).click();

        expect(emitted).toBe(1);
    });
});
