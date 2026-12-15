/** Third Party Imports */
import { describe, expect, it } from 'vitest';

/** Local Imports */
import { buildGenreTileTagColorRules } from './genre-tile-tag-color.util';

describe('buildGenreTileTagColorRules', () => {
    it('writes one dark-mode rule per genre, with the first also covering the tile tag', () => {
        const css = buildGenreTileTagColorRules('app-channel', [
            {
                name: 'Daily Headlines',
                colors: ['#C62828', '#2E7D32'],
            },
        ]);
        const rules = css.split('\n');

        expect(rules.length).toBe(2);
        expect(rules[0]).toContain(
            '.dark app-channel ntv-thumbnail-item:has([aria-label="Daily Headlines"]',
        );
        expect(rules[0]).toContain('ntv-tag:nth-of-type(1) .thumbnail-tag');
        expect(rules[0]).toContain('.thumbnail-item__info-tag .thumbnail-tag');
        expect(rules[0]).toContain('color: #C62828 !important');
        expect(rules[1]).toContain('ntv-tag:nth-of-type(2) .thumbnail-tag');
        expect(rules[1]).not.toContain('.thumbnail-item__info-tag');
    });

    it('skips colours that are not plain hex and escapes quotes in names', () => {
        const css = buildGenreTileTagColorRules('app-channel', [
            { name: 'Say "Hi"', colors: ['red;}body{', '#123456'] },
        ]);

        expect(css.split('\n').length).toBe(1);
        expect(css).toContain('[aria-label="Say \\"Hi\\""]');
        expect(css).not.toContain('body{');
    });
});
