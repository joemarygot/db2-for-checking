import { SVG_ICONS } from '@shared/constants';
import { SectionMenuOption } from '../components/interface/installations.interface';

/** Options in an installation section's "..." menu, in display order. */
export const SECTION_MENU_OPTIONS: SectionMenuOption[] = [
    { action: 'duplicate', label: 'Duplicate section', icon: SVG_ICONS.copySolid },
    { action: 'save-template', label: 'Save as template', icon: SVG_ICONS.layersSolid },
    { action: 'move-up', label: 'Move up', icon: SVG_ICONS.arrowUp },
    { action: 'move-down', label: 'Move down', icon: SVG_ICONS.arrowDown },
    {
        action: 'delete',
        label: 'Delete section',
        icon: SVG_ICONS.trashSolid,
        dividerBefore: true,
        danger: true,
    },
];
