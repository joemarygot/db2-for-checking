import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MainLayoutComponent } from './main-layout.component';

describe('MainLayoutComponent', () => {
    let component: MainLayoutComponent;
    let fixture: ComponentFixture<MainLayoutComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MainLayoutComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(MainLayoutComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('onUploadCardAction', () => {
        it("[E8] 'cancel' asks the upload service to close", () => {
            const requestClose = vi
                .spyOn(component.channelLibraryUploads, 'requestClose')
                .mockImplementation(() => undefined);

            component.onUploadCardAction('cancel');

            expect(requestClose).toHaveBeenCalled();
        });

        it("[E10] 'retry' resends the failed files", () => {
            const retryFailed = vi
                .spyOn(component.channelLibraryUploads, 'retryFailed')
                .mockImplementation(() => undefined);

            component.onUploadCardAction('retry');

            expect(retryFailed).toHaveBeenCalled();
        });
    });
});
