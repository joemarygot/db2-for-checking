/** Widget categories. */
export type WidgetCategory = 'Utility' | 'News' | 'Media';

/** Widget kinds that have their own feed page. */
export type WidgetKind = 'weather' | 'news' | 'feed';

/** Where a Weather or News feed gets its content. */
export type WidgetFeedSource = 'generated' | 'existing';

/** What a Feed widget frames on the screen. */
export type WidgetFeedType = 'filler' | 'image' | 'video' | 'live' | 'widget';

/** Weather region. */
export type WeatherRegion = 'US' | 'CA';

/** Temperature unit. */
export type WeatherUnit = 'F' | 'C';

/** What the "Brought to you by" corner of a weather screen shows. */
export type WeatherBrandType = 'logo' | 'text';

/** Look of a template. */
export type WidgetTemplateTheme = 'light' | 'dark';

/** Layout family of a template. */
export type WidgetTemplateLayout = 'current' | 'forecast' | 'news';

/** A widget of the catalog, from `/api/widgets`. */
export interface ApiWidget {
    /** Widget id. */
    widgetId: string;
    /** Kind, which decides its feed page and setup. */
    kind: WidgetKind;
    /** Display name. */
    name: string;
    /** Category. */
    category: WidgetCategory;
    /** Short description for the catalog card. */
    description: string;
    /** Longer description for the widget's feed page. */
    summary: string;
    /** Version shown on the feed page. */
    version: string;
    /** ISO-8601 time of the last widget update. */
    updatedAt: string;
    /** Number of dealers with at least one feed of this widget. */
    dealerCount: number;
    /** Number of feeds of this widget the signed-in user can see. */
    feedCount: number;
    /** Number of playlists running a feed of this widget. */
    playlistCount: number;
    /** Number of screens showing a feed of this widget. */
    screenCount: number;
    /** Whether the widget is available to dealers. */
    isEnabled: boolean;
}

/** A template that sets the look of a Weather or News feed, from `/api/widgets/templates`. */
export interface ApiWidgetTemplate {
    /** Template id. */
    templateId: string;
    /** Widget kind the template belongs to. */
    kind: Extract<WidgetKind, 'weather' | 'news'>;
    /** Display name. */
    name: string;
    /** Light or dark look. */
    theme: WidgetTemplateTheme;
    /** Layout family. */
    layout: WidgetTemplateLayout;
    /** Thumbnail image address. */
    imageUrl: string;
    /** Address of a full-screen live preview. */
    previewUrl: string;
}

/** Settings of a generated Weather feed. */
export interface WeatherFeedSettings {
    /** Country the forecast comes from. */
    region: WeatherRegion;
    /** Temperature unit. */
    unit: WeatherUnit;
    /** Zip or postal code. */
    zipCode: string;
    /** Days of forecast shown, 1 to 5. */
    days: number;
    /** Place name, Canada only. */
    location: string | null;
    /** Latitude, Canada only. */
    latitude: string | null;
    /** Longitude, Canada only. */
    longitude: string | null;
}

/** Branding of a Weather feed. */
export interface WeatherFeedBrand {
    /** Logo or text. */
    type: WeatherBrandType;
    /** Logo image address when `type` is `logo`. */
    logoUrl: string | null;
    /** Text when `type` is `text`, up to 40 characters. */
    text: string | null;
}

/** News source a generated News feed pulls headlines from. Proposed. */
export type NewsProvider =
    | 'abc'
    | 'bbc'
    | 'cbs'
    | 'cnn'
    | 'espn'
    | 'fox'
    | 'google'
    | 'mtv'
    | 'national-geographic'
    | 'irish-times';

/** Settings of a generated News feed. */
export interface NewsFeedSettings {
    /** News source of the headlines. Proposed; replaces the typed RSS address. */
    provider: NewsProvider;
    /** Number of headlines pulled from the feed. */
    results: number;
    /** Seconds each headline stays on screen. */
    transitionSeconds: number;
    /** Times the headlines loop before the playlist moves on. */
    loopCycle: number;
}

/** A feed built from a widget, from `/api/widgets/feeds`. */
export interface ApiWidgetFeed {
    /** Feed id. */
    feedId: string;
    /** Widget kind. */
    kind: WidgetKind;
    /** Feed title. */
    title: string;
    /** Optional description. */
    description: string;
    /** Dealer the feed belongs to. */
    dealerId: string;
    /** Business name of that dealer. */
    dealerName: string;
    /** Weather and News only: generated here or an existing URL. Null for Feed. */
    source: WidgetFeedSource | null;
    /** Feed address for an existing Weather or News feed, or the framed address of a Feed. */
    url: string | null;
    /** Weather and News only: chosen template. */
    templateId: string | null;
    /** Generated Weather feeds only. */
    weather: WeatherFeedSettings | null;
    /** Weather feeds only. */
    brand: WeatherFeedBrand | null;
    /** Generated News feeds only. */
    news: NewsFeedSettings | null;
    /** Feed widgets only: what it frames. */
    feedType: WidgetFeedType | null;
    /** Feed widgets of type `widget` only: the pasted HTML, CSS and JavaScript. */
    code: string | null;
    /** Thumbnail shown in lists and the playlist picker. */
    thumbnailUrl: string | null;
    /** ISO-8601 creation time. */
    createdAt: string;
    /** ISO-8601 time of the last change. */
    updatedAt: string;
}

/** Query of `GET /api/widgets/feeds`. */
export interface WidgetFeedQueryParams {
    /** Only feeds of this kind. */
    kind?: WidgetKind;
    /** Only feeds of this dealer. A dealer always gets only their own. */
    dealerId?: string;
}

/** Body of `POST /api/widgets/feeds`. */
export interface CreateWidgetFeedDto {
    /** Widget kind. */
    kind: WidgetKind;
    /** Feed title, up to 100 characters. */
    title: string;
    /** Optional description, up to 500 characters. */
    description: string;
    /** Owning dealer. Ignored for a dealer, who always owns what they create. */
    dealerId: string;
    /** Weather and News only. */
    source: WidgetFeedSource | null;
    /** Existing feed address, or the framed address of a Feed. */
    url: string | null;
    /** Weather and News only. */
    templateId: string | null;
    /** Generated Weather feeds only. */
    weather: WeatherFeedSettings | null;
    /** Weather feeds only. */
    brand: WeatherFeedBrand | null;
    /** Generated News feeds only. */
    news: NewsFeedSettings | null;
    /** Feed widgets only. */
    feedType: WidgetFeedType | null;
    /** Feed widgets of type `widget` only. */
    code: string | null;
}

/** Body of `PATCH /api/widgets/feeds/:feedId`. The kind cannot change. */
export type UpdateWidgetFeedDto = Omit<CreateWidgetFeedDto, 'kind'>;
