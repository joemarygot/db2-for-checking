/** @type {import('tailwindcss').Config} */
module.exports = {
    content: { relative: true, files: ['./src/**/*.{html,ts,scss}'] },
    theme: {
        extend: {
            fontFamily: {
                sans: ['Poppins', 'Segoe UI', 'system-ui', 'sans-serif'],
            },
            colors: {
                v1: {
                    green: '#8DCB2C',
                    'green-dark': '#78B21F',
                    'green-soft': '#EEF7E0',
                    sidebar: '#1D1D1F',
                    'sidebar-hover': '#2B2B2E',
                    ink: '#1F2937',
                    muted: '#6B7280',
                    tile: '#E3E3E3',
                    'tile-text': '#7A7A7A',
                    page: '#F4F5F7',
                    line: '#E5E7EB',
                    alert: '#E11D48',
                    news: '#1BA0C4',
                },
                brand: {
                    crimson: '#D10334',
                    red: '#E8342A',
                    orange: '#F4511E',
                    50: '#FDF1F4',
                    100: '#FBE3EA',
                },
                ink: {
                    DEFAULT: '#0B1B3F',
                    soft: '#1F2A44',
                },
                app: '#F5F6F8',
                score: {
                    up: '#1F9D55',
                    'up-bg': '#E6F7EC',
                    down: '#E03131',
                    'down-bg': '#FDE8EA',
                    rail: '#4ADE80',
                },
                primary: {
                    main: '#091635',
                    30: '#FAFAFA',
                    50: '#F3F3F5',
                    100: '#E6E7EA',
                    200: '#D8DADF',
                    300: '#C9CCD2',
                    400: '#9BA0AC',
                    600: '#586176',
                    700: '#3B455E',
                    800: '#1A2643',
                },
                accent: {
                    base: '#D10334',
                    30: '#FDF2F4',
                    50: '#FFF3EA',
                    200: '#FFC08A',
                    300: '#FF8500',
                    400: '#F4310C',
                    700: '#7E011F',
                },
                success: {
                    main: '#3ADB30',
                    50: '#E3FAE1',
                    700: '#155012',
                },
                information: {
                    50: '#EEF4FE',
                    600: '#0854E3',
                },
                hot_pink: {
                    50: '#F9F1F7',
                    600: '#A53383',
                },
                sunset: {
                    crimson: '#C41E5C',
                    red: '#E8342A',
                    orange: '#FF6B00',
                },
                theme: {
                    'fg-primary': '#091635',
                    'fg-secondary': '#586176',
                    'fg-faint': '#9BA0AC',
                    'bg-surface': '#FFFFFF',
                    'container-border': '#E5E7EB',
                },
                credit: {
                    bg: '#EEF3FF',
                    border: '#D6E0FB',
                    text: '#1D3B8B',
                    coin: '#F59F00',
                },
            },
            boxShadow: {
                card: '0 1px 3px 0 rgb(16 24 40 / 0.06), 0 1px 2px -1px rgb(16 24 40 / 0.06)',
                lift: '0 6px 16px -4px rgb(209 3 52 / 0.18)',
            },
        },
    },
    plugins: [],
};
