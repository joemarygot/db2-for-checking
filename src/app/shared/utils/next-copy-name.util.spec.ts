import { resolveNextCopyLabelName, stripCopyLabel } from './next-copy-name.util';

describe('stripCopyLabel', () => {
    it('strips a " - Copy" or " - Copy N" label', () => {
        expect(stripCopyLabel('435 playlist - Copy')).toBe('435 playlist');
        expect(stripCopyLabel('435 playlist - Copy 3')).toBe('435 playlist');
    });

    it('leaves a name without a copy label untouched', () => {
        expect(stripCopyLabel('435 playlist')).toBe('435 playlist');
        expect(stripCopyLabel('435 playlist 2')).toBe('435 playlist 2');
        expect(stripCopyLabel('Copy of things')).toBe('Copy of things');
    });
});

describe('resolveNextCopyLabelName', () => {
    it('labels the first copy " - Copy"', () => {
        expect(resolveNextCopyLabelName('435 playlist', ['435 playlist'])).toBe(
            '435 playlist - Copy',
        );
    });

    it('continues the count from the original when copying a copy', () => {
        const existing = ['435 playlist', '435 playlist - Copy'];

        expect(resolveNextCopyLabelName('435 playlist - Copy', existing)).toBe(
            '435 playlist - Copy 2',
        );
        expect(
            resolveNextCopyLabelName('435 playlist - Copy 2', [
                ...existing,
                '435 playlist - Copy 2',
            ]),
        ).toBe('435 playlist - Copy 3');
    });

    it('reuses the smallest free number', () => {
        const existing = ['435 playlist', '435 playlist - Copy 2', '435 playlist - Copy 3'];

        expect(resolveNextCopyLabelName('435 playlist', existing)).toBe('435 playlist - Copy');
        expect(resolveNextCopyLabelName('435 playlist', [...existing, '435 playlist - Copy'])).toBe(
            '435 playlist - Copy 4',
        );
    });

    it('ignores copies of other names that merely contain the original', () => {
        const existing = ['Promo', 'Promo Summer - Copy', 'My Promo - Copy'];

        expect(resolveNextCopyLabelName('Promo', existing)).toBe('Promo - Copy');
    });

    it('treats regex characters in the name literally', () => {
        expect(resolveNextCopyLabelName('Deals (50%)', ['Deals (50%) - Copy'])).toBe(
            'Deals (50%) - Copy 2',
        );
    });
});
