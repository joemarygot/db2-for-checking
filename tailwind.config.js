/** @type {import('tailwindcss').Config} */
/**
 * Component Pantry Tailwind Configuration
 *
 * This file can be imported by consuming applications to extend their Tailwind config.
 * See tailwind-preset.js for the recommended way to use this configuration.
 */
const themedAccent =
    (variable) =>
    ({ opacityValue }) =>
        opacityValue === undefined
            ? `var(${variable})`
            : `color-mix(in srgb, var(${variable}) calc(${opacityValue} * 100%), transparent)`;

module.exports = {
    content: [
        './src/**/*.{html,ts,css,scss}',
        './node_modules/@ntv360/component-pantry/**/*.{html,ts,css,mjs,js}',
    ],
    darkMode: 'class', // Enable class-based dark mode for manual toggle control only
    theme: {
        extend: {
            screens: {
                // Width at which the full navbar menu replaces the burger. Laptops (1366/1440)
                // sit below the old 1601px cut and were stuck on the mobile sheet.
                // Keep in sync with `navBreakpoint` in navbar.component.ts.
                nav: '1280px',
            },
            fontFamily: {
                report: ['"Plus Jakarta Sans"', 'Helvetica', 'Arial', 'sans-serif'],
                'report-display': ['Archivo', 'Helvetica', 'Arial', 'sans-serif'],
                sans: [
                    'Nunito',
                    'ui-sans-serif',
                    'system-ui',
                    '-apple-system',
                    'BlinkMacSystemFont',
                    'Segoe UI',
                    'Roboto',
                    'Helvetica Neue',
                    'Arial',
                    'Noto Sans',
                    'sans-serif',
                ],
            },
            colors: {
                // Toggle active color
                'toggle-active': 'var(--toggle-active-color, #8DCB2C)',
                custom: {
                    'media-label': '#7E7979',
                    'muted-label': '#767676',
                },
                // Stops of the sunset gradient, for borders and custom angles.
                sunset: {
                    crimson: '#C41E5C',
                    red: '#E8342A',
                    orange: '#FF6B00',
                },
                table: {
                    main: 'orange',
                },
                brand: {
                    orange: '#FD7902', // Figma `accent-color/400`
                },
                // Palette of the Proof of Play Report PDF.
                report: {
                    ink: '#00263E',
                    navy: '#001928',
                    red: '#EF060F',
                    deep: '#C8102E',
                    orange: '#EF8026',
                    amber: '#FF8500',
                    plum: '#A00558',
                    mist: '#F4F5F7',
                    muted: '#586176',
                    pale: '#E2E2E2',
                    blue: '#0854E3',
                    danger: '#B82A2A',
                },
                v2: {
                    primary: themedAccent('--accent-action'),
                },

                // Default theme colors (matching global.css variables)
                default: {
                    DEFAULT: '#c0c4cc',
                    primary: '#8dcb2c',
                    'primary-focused': '#7ab82a',
                    success: '#10b981',
                    danger: '#dc2626',
                    white: '#ffffff',
                    'white-focused': '#f9fafb',
                    'description-white': '#F8F8F9',
                },
                neutral: {
                    50: '#ffffff',
                    100: '#f9fafb',
                    200: '#F8F8F9',
                    300: '#999eaa',
                },
                'neutral-dark': {
                    50: '#f0f2f9',
                    100: '#d9e0f0',
                    200: '#b3c1e1',
                    300: '#8ca2d2',
                    400: '#6683c3',
                    500: '#4064b4',
                    600: '#091635',
                    700: '#071229',
                    800: '#050e1d',
                    900: '#030a11',
                },
                primary: {
                    main: '#091635',
                    30: '#FAFAFA',
                    50: '#F3F3F5',
                    100: '#E6E7EA',
                    200: '#D8DADF',
                    300: '#C9CCD2',
                    400: '#9BA0AC',
                    500: '#777F90',
                    600: '#586176',
                    700: '#3B455E',
                    800: '#1A2643',
                    900: '#0B1837',
                    950: '#060F24',
                },
                accent: {
                    main: themedAccent('--accent-action'),
                    base: '#D10334',
                    30: '#FDF2F4',
                    50: '#FFF3EA',
                    100: '#FFE2CC',
                    200: '#FFC08A',
                    300: '#FF8500',
                    400: '#F4310C',
                    500: themedAccent('--accent-action'),
                    600: themedAccent('--accent-action-strong'),
                    700: '#7E011F',
                    800: '#550115',
                    900: '#33000D',
                    950: '#1A0007',
                    range: '#F5B7C1',
                },
                description: {
                    600: '#6b7280', // gray-600
                    700: '#4b5563', // gray-700
                    500: '#9ca3af', // gray-500
                },
                tag: {
                    'foreground-active': '#8AE984', // looks green to me
                    'background-active': '#E7FAE6', // light green
                    'foreground-inactive': '#A8ADB8', // looks gray to me
                    'background-inactive': '#E0E3E6', // light gray
                },
                info: {
                    50: '#f0f6ff',
                    100: '#d1e7ff',
                    200: '#a3cfff',
                    300: '#75b7ff',
                    400: '#479fff',
                    500: '#095af3',
                    600: '#0748c2',
                    700: '#053691',
                    800: '#032460',
                    900: '#011230',
                },
                information: {
                    main: '#095AF3',
                    30: '#F6F9FE',
                    50: '#EEF4FE',
                    100: '#DCE8FD',
                    200: '#C9DBFC',
                    300: '#B4CCFB',
                    400: '#709FF8',
                    500: '#3779F5',
                    600: '#0854E3',
                    700: '#0854E3',
                    800: '#03235D',
                    900: '#02173F',
                    950: '#010F28',
                },
                alert: '#26A69A',
                info_alert: {
                    main: '#26A69A',
                    30: '#F4FBFA',
                    50: '#E9F6F5',
                    100: '#D2EDEA',
                    200: '#B9E2DE',
                    300: '#9CD6D1',
                    400: '#3FB0A6',
                    500: '#208D83',
                    600: '#196D65',
                    700: '#124E48',
                    800: '#0A2C29',
                    900: '#071D1B',
                    950: '#041211',
                },
                success: {
                    main: '#3ADB30',
                    30: '#F1FDF0',
                    50: '#E3FAE1',
                    100: '#C3F4BF',
                    200: '#9DED98',
                    300: '#6EE466',
                    400: '#31B828',
                    500: '#279220',
                    600: '#1E7019',
                    700: '#155012',
                    800: '#0C2D0A',
                    900: '#081E07',
                    950: '#051304',
                },
                warning: {
                    main: '#FFA500',
                    30: '#FFF9F0',
                    50: '#FFF2DB',
                    100: '#FFE4B3',
                    200: '#FFD485',
                    300: '#FFC150',
                    400: '#DD8F00',
                    500: '#AF7100',
                    600: '#875700',
                    700: '#603E00',
                    800: '#362300',
                    900: '#241700',
                    950: '#160E00',
                },
                // Figma variable `Background/toggle-view-bg` — the segmented view-toggle track.
                // Distinct from `accent-50` (#FFF3EA) despite reading similarly.
                'toggle-view-bg': '#FFF2E8',
                // Figma variable `Background/toggle-view-fab` (dark) — active segment of the view toggle.
                'toggle-view-fab': '#FF6A3D',
                // Figma: selected-row fill of the "Option List XL" (e.g. channel Playing Where).
                'option-active': '#FFEBDC',
                // Figma: colour swatch beside each zone in the Create Screen zone list.
                'theme-light': {
                    'fg-disabled': '#5B6478', // Figma `Foreground/disabled` (light)
                },
                theme: {
                    'accent-action': themedAccent('--accent-action'),
                    'accent-action-transparent': themedAccent('--accent-action-transparent'),
                    'fg-primary': themedAccent('--fg-primary'),
                    'fg-secondary': themedAccent('--fg-secondary'),
                    'fg-disabled': themedAccent('--fg-disabled'),
                    'fg-toggle-view': themedAccent('--fg-toggle-view'),
                    'fg-faint': themedAccent('--fg-faint'),
                    'bg-app': themedAccent('--bg-app'),
                    'bg-surface': themedAccent('--bg-surface'),
                    'bg-disabled': themedAccent('--bg-disabled'),
                    'bg-active': themedAccent('--bg-active'),
                    'bg-filter-option': themedAccent('--bg-filter-option'),
                    'bg-toggle-view': themedAccent('--bg-toggle-view'),
                    'bg-toggle-view-fab': themedAccent('--bg-toggle-view-fab'),
                    'container-border': themedAccent('--container-border'),
                    'container-mid-surface': themedAccent('--container-mid-surface'),
                    'state-lock': themedAccent('--state-lock'),
                    'state-outline': themedAccent('--state-outline'),
                },
                'zone-swatch': '#8BA7E9',
                'zone-deep': '#2F467D',
                // Figma: Create Screen "Select Background" button fill.
                'select-background': '#5273C0',
                hot_pink: {
                    main: '#8E0064',
                    50: '#F9F1F7',
                    100: '#F3E3EE',
                    200: '#ECD3E4',
                    300: '#E4C2DA',
                    400: '#CC8CB9',
                    500: '#B8609E',
                    600: '#A53383',
                    700: '#87005F',
                    800: '#500038',
                    900: '#380028',
                    950: '#26001B',
                },
                red_orange: {
                    main: '#FF5900',
                    50: '#FFF1E9',
                    100: '#FFE1D2',
                    200: '#FFD0B7',
                    300: '#FFBD9A',
                    400: '#FF7830',
                    500: '#DE4E00',
                    600: '#AC3C00',
                    700: '#7C2B00',
                    800: '#471900',
                    900: '#2F1100',
                    950: '#1E0A00',
                },
                purple: {
                    main: '#3926A6',
                    50: '#F4F3FA',
                    100: '#E8E6F5',
                    200: '#DBD7EF',
                    300: '#CDC8E8',
                    400: '#A198D5',
                    500: '#8073C6',
                    600: '#6152B8',
                    700: '#412FAA',
                    800: '#241868',
                    900: '#181046',
                    950: '#0F0A2C',
                },
                teal: {
                    main: '#26A69A',
                    50: '#E9F6F5',
                    100: '#D2EDEA',
                    400: '#3FB0A6',
                    600: '#196D65',
                },
                danger: {
                    main: '#E83E3E',
                    30: '#FEF8F8',
                    50: '#FDF1F1',
                    100: '#FBE1E1',
                    200: '#F9D0D0',
                    300: '#F7BDBD',
                    400: '#F07E7E',
                    500: '#E83E3E',
                    550: '#E73535',
                    600: '#B82A2A',
                    700: '#851E1E',
                    800: '#4C1111',
                    900: '#330C0C',
                    950: '#210808', // Main danger color (same as danger.500)
                },

                bigStone: {
                    main: '#00263E',
                    30: '#F2F7FF',
                    50: '#E8F2FF',
                    100: '#C4DEFF',
                    200: '#84C2FF ',
                    300: '#00AAFE',
                    400: '#0090D8',
                    500: '#0078B5',
                    600: '#006194 ',
                    700: '#004C75',
                    800: '#003859',
                    900: '#00263E',
                    950: '#001221 ',
                },
                jazzberryJam: {
                    main: '#A00558',
                    30: '#FFF4F7',
                    50: '#FFECF1',
                    100: '#FED2DF',
                    200: '#FEA7C4',
                    300: '#FE7BAD',
                    400: '#FE4498',
                    500: '#E80B82',
                    600: '#C3086D',
                    700: '#A00558',
                    800: '#790341',
                    900: '#460123',
                    950: '#2A0013',
                },
                red: {
                    main: '#EF060F',
                    30: '#FFF5F5',
                    50: '#FFEDED',
                    100: '#FFD2D3',
                    200: '#FEA8A9',
                    300: '#FE7E7F',
                    400: '#FE4C4D',
                    500: '#EF060F',
                    600: '#CF040B',
                    700: '#A30307',
                    800: '#750103',
                    900: '#450001',
                    950: '#2D0000',
                },
                tango: {
                    main: '#F18029 ',
                    30: '#FFF6F3',
                    50: '#FDD2C3 ',
                    100: '#FDD2C3',
                    200: '#FBA67F',
                    300: '#F18029',
                    400: '#DA7324',
                    500: '#BC631E ',
                    600: '#9B5016',
                    700: '#773C0F',
                    800: '#542907',
                    900: '#321503',
                    950: '#200B01',
                },
                shark: {
                    main: '#231F20',
                    30: '#F8F7F8',
                    50: '#F1F0F1',
                    100: '#DDDBDB',
                    200: '#C0BABC ',
                    300: '#A69EA0',
                    400: '#908386',
                    500: '#776C6F ',
                    600: '#605759',
                    700: '#4A4345 ',
                    800: '#363032',
                    900: '#231F20',
                    950: '#131011',
                },
                osloGray: {
                    main: '#898C8D',
                    30: '#F7F8F8',
                    50: '#F0F1F1',
                    100: '#DADDDE',
                    200: '#BBBFC0 ',
                    300: '#A1A4A5',
                    400: '#898C8D',
                    500: '#797C7D',
                    600: '#646667',
                    700: '#4D4E4F',
                    800: '#343636',
                    900: '#1D1E1E',
                    950: '#101111',
                },
                cloud: {
                    main: '#CCCCCC',
                    30: '#F8F8F8',
                    50: '#F1F1F1',
                    100: '#E2E2E2',
                    200: '#CCCCCC',
                    300: '#BBBBBB',
                    400: '#A4A4A4',
                    500: '#8A8A8A',
                    600: '#6F6F6F',
                    700: '#545454',
                    800: '#393939 ',
                    900: '#1E1E1E',
                    950: '#111111',
                },
                pearlWhite: {
                    main: '#FDFDFD',
                    30: '#FEFEFE',
                    50: '#FDFDFD',
                    100: '#F6F6F6',
                    200: '#E0E0E0',
                    300: '#C7C7C7',
                    400: '#ACACAC',
                    500: '#909090',
                    600: '#737373',
                    700: '#565656',
                    800: '#3A3A3A',
                    900: '#1E1E1E',
                    950: '#111111',
                },
                // Dark mode specific colors
                dark: {
                    bg: {
                        primary: '#1f2937', // gray-800
                        secondary: '#374151', // gray-700
                        tertiary: '#4b5563', // gray-600
                        app: '#0B0F1A', // Figma `Background/app` (dark)
                        surface: '#0E1322', // Figma `Background/surface` (dark)
                        'surface-hover': '#28344F', // Hovered row or option on a dark surface
                        disabled: '#252C3D', // Figma `Background/disabled` (dark)
                        'row-hover': '#182036', // Table row hover (dark)
                        'secondary-button': '#131A2B', // Figma secondary button default fill (dark)
                    },
                    text: {
                        primary: '#f9fafb', // gray-50
                        secondary: '#e5e7eb', // gray-200
                        tertiary: '#d1d5db', // gray-300
                        muted: '#9ca3af', // gray-400
                    },
                    border: {
                        primary: '#4b5563', // gray-600
                        secondary: '#6b7280', // gray-500
                        subtle: '#2F384D', // Tab strip divider on a dark surface
                        container: '#1E2742', // Figma `Container/border` (dark)
                    },
                    accent: {
                        primary: '#3b82f6', // blue-500
                        secondary: '#1d4ed8', // blue-700
                        hover: '#2563eb', // blue-600
                        action: '#FF6A3D', // Figma `accent-action` (dark)
                    },
                },
            },
            boxShadow: {
                main: '0 0 32px 0 rgba(208, 210, 218, 0.25)',
                // Tighter variant for small floating panels (e.g. the "+N" genres popover).
                popover: '0 0 16px 0 rgba(208, 210, 218, 0.25)',
                'editor-dialog': '0 30px 70px -20px rgba(14, 21, 48, 0.6)',
                'editor-canvas': '0 0 0 1px #d1d5db, 0 14px 34px -14px rgba(14, 21, 48, 0.35)',
                'editor-floatbar': '0 8px 24px -8px rgba(14, 21, 48, 0.4)',
                'editor-preview': '0 40px 90px -30px rgba(80, 110, 220, 0.35)',
                'zone-edge': 'inset 0 0 0 0.5px rgba(255, 255, 255, 0.35)',
                swatch: 'inset 0 0 0 1px rgba(0, 0, 0, 0.1)',
                'swatch-strong': 'inset 0 0 0 1px rgba(0, 0, 0, 0.12)',
            },
            backgroundImage: {
                // Crimson -> red -> orange linear gradient. Usage: `bg-gradient-sunset`
                'gradient-sunset':
                    'linear-gradient(90deg, var(--sunset-start) 0%, var(--sunset-mid) 60%, var(--sunset-end) 100%)',
                // Same stops on a diagonal. Usage: `bg-gradient-sunset-diagonal`
                'gradient-sunset-diagonal':
                    'linear-gradient(28deg, var(--sunset-start) 4%, var(--sunset-mid) 72%, var(--sunset-end) 123%)',
            },
        },
    },
    plugins: [],
};
