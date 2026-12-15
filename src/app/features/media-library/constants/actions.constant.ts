import { ActionIcon } from '../interfaces';

/**
 * More actions for the content (on ellipsis click)
 * @description `icon` represents the iconKey for the sprite svg and name represents the label for the icon
 */
export const CONTENT_MORE_ACTIONS: ActionIcon[] = [
    {
        icon: 'icon-edit',
        name: 'Edit',
    },
    {
        icon: 'copy',
        name: 'Copy',
    },
    {
        icon: 'icon-download',
        name: 'Download',
    },
    {
        icon: 'outline-trash',
        name: 'Delete',
    },
];
