/** Core Imports */
import { WidgetCategory, WidgetKind } from '@core/services/widgets/widgets.interfaces';

/** Shared Imports */
import { TableColumn } from '@shared/interfaces';

/** Local Imports */
import {
    CreateWidgetStep,
    UiFeedTypeOption,
    UiNewsProviderOption,
    UiWidgetKind,
    UiWidgetStatTrends,
    WidgetTone,
} from '../interfaces/widgets.interfaces';

/** Display details per widget kind, in catalog order. */
export const WIDGET_KINDS: UiWidgetKind[] = [
    {
        kind: 'weather',
        label: 'Weather',
        feedLabel: 'Weather Widget',
        listTitle: 'Weather Widgets',
        icon: 'cloud',
        tone: 'teal',
        pickerText: 'Generated forecast or an existing weather screen',
        searchPlaceholder: 'Search widget, dealer or template',
        dealerSearchPlaceholder: 'Search widget or template',
    },
    {
        kind: 'news',
        label: 'News',
        feedLabel: 'News Widget',
        listTitle: 'News Widgets',
        icon: 'newspaper',
        tone: 'info',
        pickerText: 'Current news display or an existing news screen',
        searchPlaceholder: 'Search widget, dealer, template or source',
        dealerSearchPlaceholder: 'Search widget, template or source',
    },
    {
        kind: 'feed',
        label: 'Feed',
        feedLabel: 'Feed Widget',
        listTitle: 'Feed Widgets',
        icon: 'globe',
        tone: 'purple',
        pickerText: 'Frame a URL (filler, image, video, live stream) or widget code',
        searchPlaceholder: 'Search widget, dealer or URL',
        dealerSearchPlaceholder: 'Search widget or URL',
    },
];

/** Colour family per category. */
export const WIDGET_CATEGORY_TONES: Record<WidgetCategory, WidgetTone> = {
    Utility: 'teal',
    News: 'warning',
    Media: 'purple',
};

/** Categories in filter order. */
export const WIDGET_CATEGORIES: WidgetCategory[] = ['Utility', 'News', 'Media'];

/** Choices of the Feed widget's feed type. */
export const WIDGET_FEED_TYPES: UiFeedTypeOption[] = [
    { value: 'filler', label: 'Filler', icon: 'rectangle-history', tone: 'neutral' },
    { value: 'image', label: 'Image Asset', icon: 'images', tone: 'teal' },
    { value: 'video', label: 'Video Asset', icon: 'videos', tone: 'orange' },
    { value: 'live', label: 'Live Stream', icon: 'clapperboard-play', tone: 'danger' },
    { value: 'widget', label: 'Widget', icon: 'code', tone: 'purple' },
];

/** Folder of the News source logos, one `<value>.svg` per source. */
export const NEWS_LOGO_PATH = 'assets/images/news-sources';

/** News sources of a generated News feed, in display order, each with its logo. */
export const NEWS_PROVIDERS: UiNewsProviderOption[] = (
    [
        { value: 'abc', label: 'ABC' },
        { value: 'bbc', label: 'BBC' },
        { value: 'cbs', label: 'CBS' },
        { value: 'cnn', label: 'CNN' },
        { value: 'espn', label: 'ESPN' },
        { value: 'fox', label: 'Fox' },
        { value: 'google', label: 'Google' },
        { value: 'mtv', label: 'MTV' },
        { value: 'national-geographic', label: 'National Geographic' },
        { value: 'irish-times', label: 'The Irish Times' },
    ] satisfies Omit<UiNewsProviderOption, 'icon'>[]
).map((source) => ({
    ...source,
    icon: `<img src="${NEWS_LOGO_PATH}/${source.value}.svg" alt="" width="20" height="20" />`,
}));

/** Columns of the catalog's list view. */
export const WIDGET_LIST_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Widget', width: '200px', noCapitalize: true },
    { field: 'category', header: 'Category', width: '130px', noCapitalize: true },
    { field: 'description', header: 'Description', width: '420px', noCapitalize: true },
    { field: 'count', header: 'Dealers Assigned', width: '150px' },
    { field: 'actions', header: 'Actions', width: '90px' },
];

/** Columns of a feed page's list view. `dealerName` is dropped for a dealer. */
export const WIDGET_FEED_COLUMNS: Record<WidgetKind, TableColumn[]> = {
    weather: [
        { field: 'title', header: 'Widget Title', width: '240px', noCapitalize: true },
        { field: 'type', header: 'Type', width: '190px', noCapitalize: true },
        { field: 'templateName', header: 'Template', width: '230px', noCapitalize: true },
        { field: 'dealerName', header: 'Dealer', width: '190px', noCapitalize: true },
        { field: 'source', header: 'Location / Source', width: '220px', noCapitalize: true },
        { field: 'created', header: 'Date Created', width: '160px', noCapitalize: true },
        { field: 'actions', header: 'Actions', width: '100px' },
    ],
    news: [
        { field: 'title', header: 'Widget Title', width: '240px', noCapitalize: true },
        { field: 'type', header: 'Type', width: '190px', noCapitalize: true },
        { field: 'templateName', header: 'Template', width: '200px', noCapitalize: true },
        { field: 'dealerName', header: 'Dealer', width: '190px', noCapitalize: true },
        { field: 'source', header: 'Source', width: '260px', noCapitalize: true },
        { field: 'created', header: 'Date Created', width: '160px', noCapitalize: true },
        { field: 'actions', header: 'Actions', width: '100px' },
    ],
    feed: [
        { field: 'title', header: 'Widget Title', width: '240px', noCapitalize: true },
        { field: 'type', header: 'Feed Type', width: '190px', noCapitalize: true },
        { field: 'dealerName', header: 'Dealer', width: '200px', noCapitalize: true },
        { field: 'source', header: 'Feed URL', width: '320px', noCapitalize: true },
        { field: 'created', header: 'Date Created', width: '160px', noCapitalize: true },
        { field: 'actions', header: 'Actions', width: '100px' },
    ],
};

/** Wizard step names. */
export const CREATE_WIDGET_STEP_NAMES: Record<CreateWidgetStep, string> = {
    info: 'Widget Information',
    content: 'Widget Content',
    template: 'Template',
    review: 'Preview and Save',
};

/** Steps of a Weather or News feed, which picks a template. */
export const CREATE_WIDGET_TEMPLATE_STEPS: CreateWidgetStep[] = [
    'info',
    'content',
    'template',
    'review',
];

/** Steps of a Feed widget, which has no template. */
export const CREATE_WIDGET_PLAIN_STEPS: CreateWidgetStep[] = ['info', 'content', 'review'];

/** Layout filter of the weather templates. */
export const WEATHER_TEMPLATE_LAYOUTS: Array<{ value: string; label: string }> = [
    { value: '', label: 'All' },
    { value: 'current', label: 'Current' },
    { value: 'forecast', label: 'Forecast' },
];

/** Theme filter of the weather templates. */
export const WEATHER_TEMPLATE_THEMES: Array<{ value: string; label: string }> = [
    { value: '', label: 'All themes' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
];

/** Weather templates per page of the Template step. */
export const WIDGET_TEMPLATE_PAGE_SIZE: number = 9;

/** Week-over-week changes on the catalog stat cards, in percent. Dummy values until an API provides them. */
export const WIDGET_STAT_TRENDS: UiWidgetStatTrends = {
    playlists: { lastWeek: '8.3', thisWeek: '12.5' },
    screens: { lastWeek: '4.1', thisWeek: '6.7' },
};

/** Feed cards or rows added by each "Show More" on a feed page. */
export const WIDGET_FEED_PAGE_SIZE: number = 10;

/** Most characters of a feed title. */
export const WIDGET_TITLE_MAX_LENGTH: number = 100;

/** Most characters of a feed description. */
export const WIDGET_DESCRIPTION_MAX_LENGTH: number = 500;

/** Most characters of the "Brought to you by" text. */
export const WIDGET_BRAND_TEXT_MAX_LENGTH: number = 40;

/** Most days of forecast a weather feed shows. */
export const WEATHER_MAX_DAYS: number = 5;

/** Placeholder headline of the news preview. */
export const NEWS_PREVIEW_HEADLINE: string =
    'Local dealership hosts community car show this Saturday';

/** Starting code of a widget-code feed. */
export const WIDGET_CODE_PLACEHOLDER: string = "Paste the widget's HTML, CSS and JavaScript";
