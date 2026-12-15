/** Core Imports */
import { WeatherUnit } from '@core/services/widgets/widgets.interfaces';

/** Local Imports */
import {
    WEATHER_TEMPLATE_DATA_TOKEN,
    WEATHER_TEMPLATE_HTML,
    WEATHER_TEMPLATE_SAMPLE_DAYS,
    WEATHER_TEMPLATE_STYLE,
} from '../constants/weather-template.constants';

/**
 * Formats a Fahrenheit temperature in the chosen unit.
 *
 * @param fahrenheit - Temperature in °F.
 * @param unit - Unit to show.
 * @returns The temperature with its unit, e.g. `'11°C'`.
 */
export function formatWeatherTemp(fahrenheit: number, unit: WeatherUnit): string {
    const value = unit === 'C' ? Math.round(((fahrenheit - 32) * 5) / 9) : fahrenheit;
    return `${value}°${unit}`;
}

/**
 * Builds the default weather template page filled with the sample forecast.
 *
 * @param days - Days of forecast to show; kept between 1 and the sample length.
 * @param unit - Temperature unit.
 * @returns The full page, ready for a sandboxed frame.
 */
export function buildWeatherTemplateHtml(days: number, unit: WeatherUnit): string {
    const count = Math.min(
        WEATHER_TEMPLATE_SAMPLE_DAYS.length,
        Math.max(1, Number.isFinite(days) ? Math.floor(days) : 1),
    );
    const data = {
        ...WEATHER_TEMPLATE_STYLE,
        displayDaysItems: WEATHER_TEMPLATE_SAMPLE_DAYS.slice(0, count).map((item) => ({
            day: item.day,
            icon: item.icon,
            temp_high: formatWeatherTemp(item.highF, unit),
            temp_low: formatWeatherTemp(item.lowF, unit),
            weather: item.weather,
        })),
    };
    const json = JSON.stringify(data).replace(/</g, '\\u003c');
    return WEATHER_TEMPLATE_HTML.replace(WEATHER_TEMPLATE_DATA_TOKEN, () => json);
}
