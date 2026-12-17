(() => {
    const STORAGE_KEY = 'app-switcher-favorites';
    const USER = { name: 'Alex Morgan', role: 'Super Admin', initials: 'AM' };

    const CATEGORIES = [
        { id: 'dms', name: 'DMS' },
        { id: 'screens', name: 'Screens' },
        { id: 'internal', name: 'Internal' },
        { id: 'flyers', name: 'Flyers' },
        { id: 'public', name: 'Public' },
    ];

    const APP_SEED = [
        ['prospect', 'Prospect Analyzer', 'dms'],
        ['gbp', 'GBP Tool', 'dms'],
        ['proposal', 'Proposal Builder', 'dms'],
        ['dash1', 'Dashboard V1', 'screens'],
        ['dash2', 'Dashboard V2', 'screens'],
        ['pulse', 'Pulse HQ', 'screens'],
        ['programmatic', 'Programmatic', 'internal'],
        ['lmp', 'LMP Tool', 'internal'],
        ['aws-cost', 'AWS Cost Explorer', 'internal'],
        ['corp-report', 'Corporate Report', 'internal'],
        ['kb', 'Knowledge Base', 'internal'],
        ['graphics', 'NTV360 Graphics', 'internal'],
        ['office', 'NTV360 Office', 'internal'],
        ['hr', 'HR Tool', 'internal'],
        ['template-library', 'NTV360 Template Library', 'internal'],
        ['franchise-template', 'Franchise Template', 'internal'],
        ['seo-checkup', 'NTV360 SEO Checkup', 'internal'],
        ['case-studies', 'Case Studies Dashboard', 'internal'],
        ['wp-donation', 'WordPress Donation Sites', 'internal'],
        ['weatherbug-gbp', 'Weatherbug x GBP Screensavers', 'internal'],
        ['order-monitor', 'Order Monitoring', 'flyers'],
        ['flyers-polotno', 'Flyers Polotno', 'flyers'],
        ['catalog', 'Product Catalog', 'flyers'],
        ['main-site', 'NTV360 Main Site', 'public'],
        ['franchise', 'NTV360 Franchise', 'public'],
        ['nctvworkph', 'NTV360 NCTVWORKph', 'public'],
    ];

    const DEFAULT_LOGO = 'assets/app-switcher/ntv-logo.svg';

    const APP_LOGOS = {
        gbp: { logo: 'assets/app-switcher/gbp-tool.svg', fill: true },
        pulse: { logo: 'assets/app-switcher/pulse-hq.svg', fill: true },
        prospect: { logo: 'assets/app-switcher/prospect-analyzer.svg' },
        proposal: { logo: 'assets/app-switcher/proposal-builder.png' },
        dash1: { logo: 'assets/app-switcher/n-compass.svg' },
        kb: { logo: 'assets/app-switcher/n-compass.svg' },
        dash2: { logo: 'assets/app-switcher/ntv-logo.svg' },
    };

    const APP_URLS = {
        prospect: '/apps/prospect/',
        gbp: '/apps/gbp/',
        proposal: '/apps/proposal/',
        dash1: '/apps/dash1/',
        dash2: '/dashboard',
        pulse: '/apps/pulse/',
        programmatic: '/apps/programmatic/',
        lmp: '/apps/lmp/',
        'aws-cost': '/apps/aws-cost/',
        'corp-report': '/apps/corp-report/',
        kb: '/apps/kb/',
        graphics: '/apps/graphics/',
        office: '/apps/office/',
        hr: '/apps/hr/',
        'template-library': '/apps/template-library/',
        'franchise-template': '/apps/franchise-template/',
        'seo-checkup': '/apps/seo-checkup/',
        'case-studies': '/apps/case-studies/',
        'wp-donation': '/apps/wp-donation/',
        'weatherbug-gbp': '/apps/weatherbug-gbp/',
        'order-monitor': '/apps/order-monitor/',
        'flyers-polotno': '/apps/flyers-polotno/',
        catalog: '/apps/catalog/',
        'main-site': '/apps/main-site/',
        franchise: '/apps/franchise/',
        nctvworkph: '/apps/nctvworkph/',
    };


    const APPS = APP_SEED.map(([id, name, category]) => ({
        id,
        name,
        category,
        ...APP_LOGOS[id],
        url: APP_URLS[id] ?? `/apps/${id}/`,
    }));

    const ICONS = {
        search: '<path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/><path d="m21 21-4.3-4.3"/>',
        star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    };

    const root = document.querySelector('[data-app-switcher]');
    if (!root) return;

    const CURRENT_APP_ID = root.dataset.currentApp;
    const DEFAULT_FAVORITES = [CURRENT_APP_ID, 'dash2', 'prospect'];
    const state = { isOpen: false, isEditing: false, term: '', favorites: readFavorites() };

    root.classList.add('app-switcher');
    root.innerHTML = `
        <button type="button" class="app-switcher__trigger" data-testid="app-switcher-trigger" title="Switch app">
            <svg class="app-switcher__glyph" width="16" height="16" viewBox="0 0 12 12" fill="none">
                <defs>
                    <linearGradient id="app-switcher-glyph-gradient" x1="0" y1="0" x2="12" y2="12" gradientUnits="userSpaceOnUse">
                        <stop class="app-switcher__glyph-start" offset="0" />
                        <stop class="app-switcher__glyph-end" offset="1" />
                    </linearGradient>
                </defs>
                ${glyphCells()}
            </svg>
        </button>`;

    const trigger = root.querySelector('.app-switcher__trigger');
    let backdrop = null;
    let panel = null;

    function glyphCells() {
        const cells = [];
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                const ring = Math.abs(col - 1) + Math.abs(row - 1);
                const hub = ring === 0 ? ' app-switcher__cell--hub' : '';
                cells.push(
                    `<rect class="app-switcher__cell${hub}" x="${1.2 + col * 3.75}" y="${1.2 + row * 3.75}" width="2.1" height="2.1" rx="0.55" style="--ring:${ring}" />`,
                );
            }
        }
        return cells.join('');
    }

    function icon(name, size) {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
    }

    function escapeHtml(value) {
        return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    }

    function readFavorites() {
        try {
            const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
            const ids = Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
            return ids.length ? ids : DEFAULT_FAVORITES;
        } catch {
            return DEFAULT_FAVORITES;
        }
    }

    function matches(app) {
        const term = state.term.trim().toLowerCase();
        if (!term) return true;
        const category = CATEGORIES.find((c) => c.id === app.category);
        return app.name.toLowerCase().includes(term) || category.name.toLowerCase().includes(term);
    }

    function tile(app) {
        const classes = ['app-switcher__tile'];
        if (app.id === CURRENT_APP_ID) classes.push('app-switcher__tile--current');
        if (state.isEditing) classes.push('app-switcher__tile--editing');
        const badgeClasses = ['app-switcher__badge'];
        badgeClasses.push('app-switcher__badge--logo');
        if (app.fill) badgeClasses.push('app-switcher__badge--logo-fill');
        const badge = `<img class="app-switcher__logo" src="${app.logo || DEFAULT_LOGO}" alt="${escapeHtml(app.name)}" />`;
        const here = app.id === CURRENT_APP_ID ? '<span class="app-switcher__here">You\'re here</span>' : '';
        const pin = state.isEditing
            ? `<span class="app-switcher__pin${state.favorites.includes(app.id) ? ' app-switcher__pin--on' : ''}">${icon('star', 11)}</span>`
            : '';
        return `<button type="button" class="${classes.join(' ')}" data-app-tile data-app-id="${app.id}" data-testid="app-switcher-tile-${app.id}">
            <span class="${badgeClasses.join(' ')}">${badge}</span>
            <span class="app-switcher__tile-text"><span class="app-switcher__tile-name">${escapeHtml(app.name)}</span>${here}</span>
            ${pin}
        </button>`;
    }

    function section(title, apps, withEdit, testId) {
        const edit = withEdit
            ? `<button type="button" class="app-switcher__edit${state.isEditing ? ' app-switcher__edit--active' : ''}" data-edit data-testid="app-switcher-edit">${state.isEditing ? 'Done' : 'Edit'}</button>`
            : '';
        return `<section class="app-switcher__section" data-testid="${testId}">
            <header class="app-switcher__section-head">
                <h4 class="app-switcher__section-title">${title}<span class="app-switcher__count">${apps.length}</span></h4>
                ${edit}
            </header>
            <div class="app-switcher__tiles">${apps.map(tile).join('')}</div>
        </section>`;
    }

    function renderBody() {
        const favorites = state.favorites
            .map((id) => APPS.find((app) => app.id === id))
            .filter((app) => app && matches(app));
        const groups = CATEGORIES.map((category) => ({
            ...category,
            apps: APPS.filter((app) => app.category === category.id && matches(app)),
        })).filter((group) => group.apps.length);

        if (!favorites.length && !groups.length) {
            return `<div class="app-switcher__empty" data-testid="app-switcher-empty">No apps match "${escapeHtml(state.term)}"</div>`;
        }
        const favoriteSection = favorites.length
            ? section('Your favorites', favorites, true, 'app-switcher-favorites')
            : '';
        const groupSections = groups
            .map((group, i) => section(group.name, group.apps, !favorites.length && i === 0, `app-switcher-group-${group.id}`))
            .join('');
        return favoriteSection + groupSections;
    }

    function refreshBody() {
        if (panel) panel.querySelector('.app-switcher__body').innerHTML = renderBody();
    }

    function open() {
        state.isOpen = true;
        trigger.classList.add('app-switcher__trigger--open');

        backdrop = document.createElement('div');
        backdrop.className = 'app-switcher__backdrop';
        backdrop.dataset.testid = 'app-switcher-backdrop';
        backdrop.addEventListener('click', close);

        panel = document.createElement('div');
        panel.className = 'app-switcher__panel';
        panel.dataset.testid = 'app-switcher-panel';
        panel.innerHTML = `
            <div class="app-switcher__account" data-testid="app-switcher-account">
                <div class="app-switcher__avatar">${USER.initials}</div>
                <div class="app-switcher__identity">
                    <span class="app-switcher__name">${USER.name}</span>
                    <span class="app-switcher__role">${USER.role}</span>
                </div>
                <div class="app-switcher__signed">
                    <span class="app-switcher__signed-pill"><span class="app-switcher__signed-dot"></span><span>Signed in</span></span>
                    <span class="app-switcher__signed-note">One account, all apps</span>
                </div>
            </div>
            <div class="app-switcher__search">
                ${icon('search', 16)}
                <input type="text" class="app-switcher__search-input" placeholder="Search apps" data-testid="app-switcher-search" />
                <kbd class="app-switcher__kbd">/</kbd>
            </div>
            <div class="app-switcher__body">${renderBody()}</div>
            <footer class="app-switcher__footer">
                <span data-testid="app-switcher-total">${APPS.length} apps</span>
                <a class="app-switcher__all" href="javascript:void(0)" data-testid="app-switcher-all">Open all tools
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 8L8 2M8 2H3.5M8 2V6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </a>
            </footer>`;

        const input = panel.querySelector('input');
        input.addEventListener('input', () => {
            state.term = input.value;
            refreshBody();
        });
        panel.addEventListener('click', onPanelClick);

        root.append(backdrop, panel);
        setTimeout(() => input.focus());
    }

    function close() {
        if (!state.isOpen) return;
        state.isOpen = false;
        state.isEditing = false;
        state.term = '';
        trigger.classList.remove('app-switcher__trigger--open');
        backdrop?.remove();
        panel?.remove();
        backdrop = null;
        panel = null;
        trigger.focus();
    }

    function onPanelClick(event) {
        if (event.target.closest('[data-edit]')) {
            state.isEditing = !state.isEditing;
            refreshBody();
            return;
        }
        const tileEl = event.target.closest('[data-app-tile]');
        if (!tileEl) return;
        const app = APPS.find((a) => a.id === tileEl.dataset.appId);
        if (state.isEditing) {
            toggleFavorite(app);
            return;
        }
        if (app.id === CURRENT_APP_ID) {
            close();
            return;
        }
        window.location.assign(app.url);
        close();
    }

    function toggleFavorite(app) {
        const previous = state.favorites;
        state.favorites = previous.includes(app.id)
            ? previous.filter((id) => id !== app.id)
            : [...previous, app.id];
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.favorites));
        } catch {
            state.favorites = previous;
        }
        refreshBody();
    }

    function moveFocus(event) {
        const tiles = [...panel.querySelectorAll('[data-app-tile]')];
        if (!tiles.length) return;
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[event.key];
        if (!step) return;
        event.preventDefault();
        const current = tiles.indexOf(document.activeElement);
        const next = current === -1 ? 0 : Math.min(Math.max(current + step, 0), tiles.length - 1);
        tiles[next].focus();
    }

    trigger.addEventListener('click', () => (state.isOpen ? close() : open()));

    document.addEventListener('click', (event) => {
        if (state.isOpen && event.target.isConnected && !root.contains(event.target)) close();
    });

    document.addEventListener('keydown', (event) => {
        if (!state.isOpen) return;
        if (event.key === 'Escape') {
            close();
            return;
        }
        if (event.key === '/' && event.target.tagName !== 'INPUT') {
            event.preventDefault();
            panel.querySelector('input').focus();
            return;
        }
        if (event.key.startsWith('Arrow')) moveFocus(event);
    });
})();
