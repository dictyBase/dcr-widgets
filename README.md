# dcr-widgets

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Drop-in Dicty Community Resource (DCR) Web Components for embedding live *Dictyostelium* Stock Center search and catalog browsing onto any website, CMS, or lab portal. Load only the widget bundle you need, or load the full suite in one `<script type="module">` tag—zero build tools or host JavaScript required.

## Table of Contents

- [Choose a bundle](#choose-a-bundle)
- [Widgets](#widgets)
  - [`<dcr-search-box>` — Autocomplete search bar](#dcr-search-box--autocomplete-search-bar)
  - [`<dcr-catalog-list>` — Browsable catalog list & table](#dcr-catalog-list--browsable-catalog-list--table)
  - [Use Search + Catalog List together (Zero JS)](#use-search--catalog-list-together-zero-js)
- [Advanced integration](#advanced-integration)
- [Architecture and contributing](#architecture-and-contributing)
- [License](#license)

## Choose a bundle

Load a standalone bundle when a page uses one widget, or load `dcr-widgets.min.js` when a page uses multiple widgets. Use jsDelivr as the default CDN with the rolling `@dist` ref.

**Autocomplete search bar only:**

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-search-box.min.js"></script>
```

**Catalog list and table only:**

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-catalog-list.min.js"></script>
```

**All DCR widgets in one bundle:**

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-widgets.min.js"></script>
```

To pin a release in production, add the `dist-` prefix to a tag from [GitHub Releases](https://github.com/dictyBase/dcr-widgets/releases). For example, release `v1.2.3` maps to `@dist-v1.2.3`:

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist-v1.2.3/dcr-widgets.min.js"></script>
```

As a fallback CDN, use `esm.sh` with `?raw`:

```html
<script type="module" src="https://esm.sh/gh/dictyBase/dcr-widgets@dist/dcr-widgets.min.js?raw"></script>
```

![Choosing between dcr-search-box.min.js, dcr-catalog-list.min.js, and dcr-widgets.min.js](docs/diagrams/bundle-choice.svg)

Embedding via Vite, Next.js, or Astro? See **[Frameworks and SPA routers](docs/ADVANCED_INTEGRATION.md#frameworks-and-spa-routers)**.

## Widgets

Each widget has its own visual guide with before/after diagrams, theme previews, URL options, and copy-paste CSS recipes.

### `<dcr-search-box>` — Autocomplete search bar

Debounced strain and plasmid suggestions with grouped results, keyboard navigation, optional landing hero/backdrop, and customizable destination URLs.

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-search-box.min.js"></script>

<dcr-search-box></dcr-search-box>
```

![Default dcr-search-box with live grouped results](docs/diagrams/quick-start-live.svg)

→ **Read the full guide: [docs/SEARCH_BOX.md](docs/SEARCH_BOX.md)**

### `<dcr-catalog-list>` — Browsable catalog list & table

Paginated card list or dense table supporting full-text search, curated strain/plasmid slices (`gwdi`, `bacterial`, `goldenbraid`), interactive filter pills, availability dots, and biological markup (`<i>`, `<sup>`, `<sub>`).

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-catalog-list.min.js"></script>

<dcr-catalog-list></dcr-catalog-list>
```

![Default dcr-catalog-list card layout and live elements](docs/diagrams/catalog-list-overview.svg)

→ **Read the full guide: [docs/CATALOG_LIST.md](docs/CATALOG_LIST.md)**

### Use Search + Catalog List together (Zero JS)

Connect a header or hero `<dcr-search-box>` directly to `<dcr-catalog-list>` with the `search-box` HTML attribute—no JavaScript event listeners required:

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-widgets.min.js"></script>

<header>
  <dcr-search-box id="top-search" size="sm"></dcr-search-box>
</header>

<main>
  <dcr-catalog-list
    search-box="#top-search"
    heading="Catalog Results"
    show-filters
    show-view-switcher
  ></dcr-catalog-list>
</main>
```

![Header dcr-search-box linked to dcr-catalog-list on the same page](docs/diagrams/catalog-option-linked-search.svg)

See all three zero-JS integration patterns (`show-search`, `search-box="#id"`, and two-page `sync-url`) in **[Combine with `<dcr-search-box>`](docs/CATALOG_LIST.md#combine-with-dcr-search-box-zero-js)**.

## Advanced integration

Looking for fine-grained `::part(...)` styling, query debounce/threshold tuning, FOUC guards, or React / Next.js / Astro SPA router events? See **[docs/ADVANCED_INTEGRATION.md](docs/ADVANCED_INTEGRATION.md)**.

## Architecture and contributing

Contributors and maintainers looking for the Shadow DOM boundary architecture, pure functional internals, Vite bundle configs, or local Yarn development commands should read **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## License

BSD-2-Clause.
