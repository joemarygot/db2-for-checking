import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalHeadingComponent } from './modal-heading.component';

describe('ModalHeadingComponent', () => {
    function mount(description: string) {
        TestBed.configureTestingModule({
            imports: [ModalHeadingComponent],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(ModalHeadingComponent);
        fixture.componentRef.setInput('title', 'Add Tag');
        fixture.componentRef.setInput('description', description);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    it('shows the title and description', () => {
        const el = mount('Pick a name');
        expect(el.querySelector('[data-testid="modal-heading-title"]')?.textContent).toContain(
            'Add Tag',
        );
        expect(
            el.querySelector('[data-testid="modal-heading-description"]')?.textContent,
        ).toContain('Pick a name');
    });

    it('leaves the description out when empty', () => {
        const el = mount('');
        expect(el.querySelector('[data-testid="modal-heading-description"]')).toBeNull();
    });
});
