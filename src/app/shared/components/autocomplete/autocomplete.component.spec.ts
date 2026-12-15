import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AutocompleteComponent } from './autocomplete.component';

describe('AutocompleteComponent', () => {
    let component: AutocompleteComponent;
    let fixture: ComponentFixture<AutocompleteComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AutocompleteComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(AutocompleteComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('formats unresolved selectionKey string as City, State when identity is selectionKey', () => {
        fixture.componentRef.setInput('selectionIdentityProp', 'selectionKey');
        const getLabel = component['getOptionLabel'].bind(component) as (o: unknown) => string;

        expect(getLabel('Louisville|Kentucky|SE')).toBe('Louisville, Kentucky');
        expect(getLabel('Austin')).toBe('Austin');
    });

    it('shows pipe-delimited string unchanged when selectionIdentityProp is not selectionKey', () => {
        const getLabel = component['getOptionLabel'].bind(component) as (o: unknown) => string;

        expect(getLabel('Louisville|Kentucky|SE')).toBe('Louisville|Kentucky|SE');
    });
});
