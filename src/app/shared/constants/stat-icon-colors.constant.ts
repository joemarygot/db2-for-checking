/** Icon colour and its 12% tile background, as one KPI card icon is painted. */
export interface StatIconColor {
    /** Icon colour. */
    iconColor: string;

    /** Tile background: the icon colour at 12%. */
    bgColor: string;
}

/**
 * The KPI card icon palette from the design: each icon sits on a tile of its own colour at 12%.
 * Pick a different colour for each card of a page.
 */
export const STAT_ICON_COLORS: Record<
    | 'accent'
    | 'danger'
    | 'success'
    | 'information'
    | 'warning'
    | 'infoAlert'
    | 'hotPink'
    | 'redOrange'
    | 'purple',
    StatIconColor
> = {
    accent: { iconColor: '#D10334', bgColor: 'rgba(209, 3, 52, 0.12)' },
    danger: { iconColor: '#E73535', bgColor: 'rgba(231, 53, 53, 0.12)' },
    success: { iconColor: '#3ADB30', bgColor: 'rgba(58, 219, 48, 0.12)' },
    information: { iconColor: '#095AF3', bgColor: 'rgba(9, 90, 243, 0.12)' },
    warning: { iconColor: '#FFA500', bgColor: 'rgba(255, 165, 0, 0.12)' },
    infoAlert: { iconColor: '#26A69A', bgColor: 'rgba(38, 166, 154, 0.12)' },
    hotPink: { iconColor: '#8E0064', bgColor: 'rgba(142, 0, 100, 0.12)' },
    redOrange: { iconColor: '#FF5900', bgColor: 'rgba(255, 89, 0, 0.12)' },
    purple: { iconColor: '#3926A6', bgColor: 'rgba(57, 38, 166, 0.12)' },
};
