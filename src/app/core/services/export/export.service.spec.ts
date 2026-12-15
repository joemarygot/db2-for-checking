import { TestBed } from '@angular/core/testing';

import { ExportService } from './export.service';

describe('ExportService', () => {
    let service: ExportService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(ExportService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('formula injection sanitization (NDA-4.3)', () => {
        /** Access the private sanitizer for focused unit testing. */
        const sanitize = (value: string): string =>
            (
                service as unknown as {
                    sanitizeForFormulaInjection(v: string): string;
                }
            )['sanitizeForFormulaInjection'](value);

        it('prefixes a single quote to values starting with a formula trigger', () => {
            expect(sanitize('=1+1')).toBe("'=1+1");
            expect(sanitize('=HYPERLINK("http://evil","click")')).toBe(
                '\'=HYPERLINK("http://evil","click")',
            );
            expect(sanitize('+1+1')).toBe("'+1+1");
            expect(sanitize('-1+1')).toBe("'-1+1");
            expect(sanitize('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
            expect(sanitize('\tinjected')).toBe("'\tinjected");
            expect(sanitize('\rinjected')).toBe("'\rinjected");
        });

        it('leaves safe values untouched', () => {
            expect(sanitize('hello')).toBe('hello');
            expect(sanitize('123')).toBe('123');
            expect(sanitize('a=b')).toBe('a=b');
            expect(sanitize('')).toBe('');
            expect(sanitize('user@example.com')).toBe('user@example.com');
        });
    });
});
