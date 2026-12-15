import { Directive, HostListener, input } from '@angular/core';

import { copyToClipboard } from '@shared/utils';

@Directive({
    selector: '[appCopy]',
    standalone: true,
})
export class CopyDirective {
    /**
     * The text content to copy to the clipboard.
     */
    textToCopy = input<string>('', { alias: 'appCopy' });

    @HostListener('click', ['$event'])
    async copyText(event: MouseEvent) {
        event.preventDefault();
        event.stopPropagation();

        await copyToClipboard(this.textToCopy(), event);
    }
}
