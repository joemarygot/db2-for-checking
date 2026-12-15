/** Core Imports */
import {
    NewsProvider,
    WidgetCategory,
    WidgetFeedType,
    WidgetKind,
} from '@core/services/widgets/widgets.interfaces';

/** Shared Imports */
import { StatsData } from '@shared/interfaces';

/** Colour family of a widget kind, category or feed type. */
export type WidgetTone = 'teal' | 'info' | 'purple' | 'warning' | 'orange' | 'danger' | 'neutral';

/** Display details of a widget kind. */
export interface UiWidgetKind {
    /** Kind. */
    kind: WidgetKind;
    /** Name, as in "Weather". */
    label: string;
    /** Name of one feed, as in "Weather Feed". */
    feedLabel: string;
    /** Heading of the feed list, as in "Weather Feeds". */
    listTitle: string;
    /** Sprite icon id. */
    icon: string;
    /** Colour family. */
    tone: WidgetTone;
    /** Line under the kind on the Create Widget type picker. */
    pickerText: string;
    /** Search placeholder on the feed page. */
    searchPlaceholder: string;
    /** Search placeholder on the feed page for a dealer, who has no Dealer column. */
    dealerSearchPlaceholder: string;
}

/** A widget card or row of the catalog. */
export interface UiWidget {
    /** Widget id, also the table row id. */
    id: string;
    /** Kind. */
    kind: WidgetKind;
    /** Name. */
    name: string;
    /** Category. */
    category: WidgetCategory;
    /** Short description. */
    description: string;
    /** Sprite icon id. */
    icon: string;
    /** Colour family. */
    tone: WidgetTone;
    /** Dealers assigned for an admin, or the dealer's own feeds. */
    count: number;
    /** Whether the widget is available to dealers. */
    isEnabled: boolean;
}

/** A stat card above the catalog, with the colour of its icon tile. */
export interface UiWidgetStatCard {
    /** Icon tile colour. */
    tone: 'accent' | 'teal' | 'info';
    /** Card content. */
    data: StatsData;
}

/** Last week and this week changes of one stat card, in percent. */
export interface UiWidgetWeekTrend {
    /** Change of last week. */
    lastWeek: string;
    /** Change of this week. */
    thisWeek: string;
}

/** Week changes of the catalog stat cards. */
export interface UiWidgetStatTrends {
    /** Used in Playlists card. */
    playlists: UiWidgetWeekTrend;
    /** Playing on Screens card. */
    screens: UiWidgetWeekTrend;
}

/** One day of the sample forecast in the weather template preview. */
export interface WeatherTemplateDay {
    /** Short day name. */
    day: string;
    /** Address of the condition picture. */
    icon: string;
    /** High temperature in °F. */
    highF: number;
    /** Low temperature in °F. */
    lowF: number;
    /** Condition text. */
    weather: string;
}

/** Look settings the weather template reads. */
export interface WeatherTemplateStyle {
    /** Address of the page background picture. */
    backgroundImage: string;
    /** Address of the picture above the forecast. */
    bannerDisplayImage: string;
    /** Background colour of each day box. */
    boxBackground: string;
    /** Colour of the day name. */
    dayTextColor: string;
    /** Colour of the condition text. */
    descriptionColor: string;
    /** Font family name. */
    fontFamily: string;
    /** Address of the picture below the forecast; empty for none. */
    footerDisplayImage: string;
    /** Width of the banner picture, in pixels. */
    bannerDisplayImageSize: number;
    /** Width of the footer picture, in pixels. */
    footerDisplayImageSize: number;
    /** Colour of the high temperature. */
    tempHighColor: string;
    /** Colour of the low temperature. */
    tempLowColor: string;
}

/** A feed card or row of a feed page. */
export interface UiWidgetFeed {
    /** Feed id, also the table row id. */
    id: string;
    /** Title. */
    title: string;
    /** Description, or empty. */
    description: string;
    /** Type label, as in "Generated Feed" or "Live Stream". */
    type: string;
    /** Sprite icon of the type. */
    typeIcon: string;
    /** Colour family of the type. */
    typeTone: WidgetTone;
    /** Template name, or `'—'`. */
    templateName: string;
    /** Template or feed thumbnail. */
    imageUrl: string;
    /** Owning dealer. */
    dealerName: string;
    /** Location, RSS address, framed address or code summary. */
    source: string;
    /** Formatted creation time. */
    created: string;
    /** Address opened by the eye button, or null for widget code. */
    openUrl: string | null;
    /** Widget code opened by the eye button, or null. */
    code: string | null;
}

/** A choice of the Feed widget's feed type. */
export interface UiFeedTypeOption {
    /** Feed type. */
    value: WidgetFeedType;
    /** Label. */
    label: string;
    /** Sprite icon id. */
    icon: string;
    /** Colour family. */
    tone: WidgetTone;
}

/** A choice of a generated News feed's source. */
export interface UiNewsProviderOption {
    /** News source. */
    value: NewsProvider;
    /** Name shown on the tile. */
    label: string;
    /** Logo shown beside the name in the dropdown, as an `<img>` tag the pantry dropdown renders. */
    icon: string;
}

/** One row of the Preview and Save summary. */
export interface UiSummaryRow {
    /** Label. */
    label: string;
    /** Value. */
    value: string;
}

/** A step of the Create Widget wizard. */
export type CreateWidgetStep = 'info' | 'content' | 'template' | 'review';
