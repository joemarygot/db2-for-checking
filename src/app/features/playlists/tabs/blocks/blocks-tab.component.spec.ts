import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BlocksTabComponent } from './blocks-tab.component';

describe('BlocksTabComponent', () => {
    let component: BlocksTabComponent;
    let fixture: ComponentFixture<BlocksTabComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BlocksTabComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(BlocksTabComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
