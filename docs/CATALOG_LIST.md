# `<dcr-catalog-list>` — Integrator Guide

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Drop-in Dicty Stock Center catalog browser and search results list/table. Embed curated strain or plasmid collections anywhere, switch between cards and dense tables, and pair seamlessly with `<dcr-search-box>` using **HTML attributes alone—zero JavaScript required**.

Looking for the standalone autocomplete bar? See **[Search Box Guide](SEARCH_BOX.md)** or return to the **[Suite Overview](../README.md)**.

## Table of Contents

- [Quick start](#quick-start)
- [Combine with `<dcr-search-box>` (Zero JS)](#combine-with-dcr-search-box-zero-js)
  - [Option 1: Built-in search input (`show-search`)](#option-1-built-in-search-input-show-search)
  - [Option 2: Link a header `<dcr-search-box>` on the same page (`search-box`)](#option-2-link-a-header-dcr-search-box-on-the-same-page-search-box)
  - [Option 3: Two-page handoff via URL query parameters (`sync-url`)](#option-3-two-page-handoff-via-url-query-parameters-sync-url)
- [Curated slices, filter pills, and List / Table views](#curated-slices-filter-pills-and-list--table-views)
- [Switch between dicty, nord, and dark themes](#switch-between-dicty-nord-and-dark-themes)
- [Point item links at your own URLs](#point-item-links-at-your-own-urls)
- [Match your brand with CSS custom properties](#match-your-brand-with-css-custom-properties)
- [Advanced integration](#advanced-integration)
- [Quick reference](#quick-reference)
- [License](#license)

## Quick start

Use `dcr-catalog-list.min.js` when a page only needs the catalog list, or load `dcr-widgets.min.js` if you also embed `<dcr-search-box>`:

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-catalog-list.min.js"></script>

<dcr-catalog-list></dcr-catalog-list>
```

**What your visitors see out of the box:**

![Default dcr-catalog-list card layout and live elements](diagrams/catalog-list-overview.svg)

Every card renders with zero extra code:

1. **Biological formatting:** Strain genotypes and plasmid names render italic genes, superscripts, and Greek symbols cleanly (`<i>sadA</i><sup>-</sup>`, `γ-tubulin`).
2. **Live stock availability:** Each card displays an `Available` (green dot) or `Out of stock` (slate dot) indicator.
3. **Search match context:** When showing search results, a footer shows which field matched (`Matches Genotype “axeA1,sadA-[sadA-KO]”`), omitting duplicate summary echoes.
4. **Cursor pagination:** `"Load more stocks"` appends the next batch inline until every matching stock is loaded.

## Combine with `<dcr-search-box>` (Zero JS)

Pick whichever layout matches your site—none of these three patterns require writing JavaScript event handlers:

### Option 1: Built-in search input (`show-search`)

Use `dcr-catalog-list.min.js` by itself when the search input belongs directly above the filter pills and results:

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-catalog-list.min.js"></script>

<dcr-catalog-list
  heading="Dicty Stock Catalog"
  show-search
  show-filters
  show-view-switcher
></dcr-catalog-list>
```

**What renders on screen:**

![Built-in show-search input, filter pills, and List/Table switcher](diagrams/catalog-option-show-search.svg)

### Option 2: Link a header `<dcr-search-box>` on the same page (`search-box`)

Use `dcr-widgets.min.js` when `<dcr-search-box>` sits in a top navbar or hero banner and `<dcr-catalog-list>` sits down in `<main>`. Point `search-box` at the search element's CSS selector (just like `<label for="...">`):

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

**What happens on search or click:**

![Header dcr-search-box linked to dcr-catalog-list on the same page](diagrams/catalog-option-linked-search.svg)

- Pressing `Enter` or clicking `"See all search results"` in `#top-search` updates `<dcr-catalog-list>` in place without reloading the page.
- Clicking an individual strain or plasmid suggestion in `#top-search` still navigates directly to that stock's detail page.

### Option 3: Two-page handoff via URL query parameters (`sync-url`)

Keep your home page lightweight with only `dcr-search-box.min.js`, and send `"See all search results"` / `Enter` submissions to a dedicated `/catalog.html` page that runs `dcr-catalog-list.min.js`:

**1. `index.html`**

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-search-box.min.js"></script>

<dcr-search-box
  show-hero
  catalog-url-template="/catalog.html?q={query}"
></dcr-search-box>
```

**2. `catalog.html`**

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-catalog-list.min.js"></script>

<dcr-catalog-list
  sync-url
  heading="Search Results"
  show-search
  show-filters
  show-view-switcher
></dcr-catalog-list>
```

**What happens across pages:**

![Two-page handoff from hero dcr-search-box to sync-url dcr-catalog-list](diagrams/catalog-option-sync-url.svg)

`sync-url` reads `?q=`, `?entity=`, `?group=`, and `?in_stock=` on page load and keeps the URL bar shareable as visitors toggle filter pills.

## Curated slices, filter pills, and List / Table views

Embed pre-filtered collections (such as GWDI strains or Golden Braid plasmids), add interactive filter pills with `show-filters`, or switch to a compact sticky-header table with `view="table"` and `show-view-switcher`.

> [!TIP]
> **Use when**
> - **`entity` + `group` + `only-in-stock`:** showcase a specific subset such as `entity="strain" group="gwdi" only-in-stock` or `entity="plasmid" group="goldenbraid"`.
> - **`show-filters`:** let visitors switch between `All Results`, `Strains` (`Regular Strains`, `GWDI Strains`, `Bacterial Strains`), `Plasmids` (`Regular Plasmids`, `Golden Braid Plasmids`), and `Available items only`.
> - **`view="table"` / `show-view-switcher`:** display dense rows with `Stock`, `Matched Field` (in search mode), `Summary`, and `Availability`, or let visitors toggle between cards and table.

### Curated strain cards with filter pills

```html
<dcr-catalog-list
  entity="strain"
  group="gwdi"
  only-in-stock
  show-filters
  show-view-switcher
></dcr-catalog-list>
```

**What changes visually:**

![Default catalog list versus curated GWDI slice with filter pills and List/Table switcher](diagrams/catalog-slice-gwdi-cards.svg)

### Compact plasmid table with custom heading and page size

```html
<dcr-catalog-list
  heading="Golden Braid Plasmids"
  entity="plasmid"
  group="goldenbraid"
  view="table"
  page-size="30"
></dcr-catalog-list>
```

**What renders on screen:**

![Dense Golden Braid plasmid table with custom heading and 30-item batch pagination](diagrams/catalog-slice-goldenbraid-table.svg)

## Switch between dicty, nord, and dark themes

`<dcr-catalog-list>` shares the exact same `theme` attribute presets (`"dicty"`, `"nord"`, and `"dark"`) as `<dcr-search-box>`. When both widgets sit on one page, setting `theme` on both keeps cards, pills, badges, and search results visually unified:

```html
<!-- Nord palette on a documentation or portal page -->
<dcr-catalog-list theme="nord" show-filters show-view-switcher></dcr-catalog-list>

<!-- Dark teal palette inside a dark host section -->
<section style="background: #0d211d; padding: 24px;">
  <dcr-catalog-list theme="dark" show-filters></dcr-catalog-list>
</section>
```

**What changes visually:**

![Catalog list built-in themes: dicty, nord, and dark](diagrams/catalog-themes-comparison.svg)

## Point item links at your own URLs

Just like `<dcr-search-box>`, every clickable strain or plasmid title uses **Option A** (`stockcenter-url` + `target`) or **Option C** (`strain-url-template`, `plasmid-url-template`), with automatic fallback to `stockcenter-url` for any omitted template:

### Option A: swap the base URL and open in a new tab

```html
<dcr-catalog-list
  stockcenter-url="https://dictybase.org/stockcenter"
  target="_blank"
></dcr-catalog-list>
```

**What changes on click:**

![Catalog Option A base URL rewrite and target=_blank new-tab navigation](diagrams/catalog-url-option-a.svg)

### Option C: custom route template with Option A fallback

```html
<dcr-catalog-list
  stockcenter-url="https://mirror.dictybase.org/stock"
  strain-url-template="https://mylab.edu/stocks?strain={id}"
></dcr-catalog-list>
```

**What changes on click:**

![Catalog Option C strain URL override with automatic plasmid fallback to stockcenter-url](diagrams/catalog-url-option-c.svg)

## Match your brand with CSS custom properties

`<dcr-catalog-list>` inherits every `--dcr-*` token from your page stylesheet—so one CSS block on a wrapper `<div>` skins both `<dcr-search-box>` and `<dcr-catalog-list>` together.

```html
<style>
  .portal-theme {
    --dcr-accent: #1d4ed8;
    --dcr-accent-hover: #1e40af;
    --dcr-active-bg: #eff6ff;
    --dcr-hover-bg: #f8fafc;
    --dcr-ring: rgba(29, 78, 216, 0.22);
    --dcr-catalog-max-width: 960px;
    --dcr-available-fg: #15803d;
    --dcr-available-dot: #22c55e;
  }
</style>

<div class="portal-theme">
  <dcr-search-box id="portal-search" size="md"></dcr-search-box>
  <dcr-catalog-list
    search-box="#portal-search"
    show-filters
    show-view-switcher
  ></dcr-catalog-list>
</div>
```

**What changes visually:**

![Skinning dcr-search-box and dcr-catalog-list together with .portal-theme tokens](diagrams/catalog-brand-skinning.svg)

## Advanced integration

Need per-element `::part(...)` CSS overrides, debounce/GraphQL tuning, FOUC guards, or JavaScript `dcr-item-select` / `dcr-filter-change` event listeners for React, Next.js, or Astro? See **[ADVANCED_INTEGRATION.md](ADVANCED_INTEGRATION.md)**.

## Quick reference

<details>
<summary><strong>Everyday HTML attributes (16 attributes)</strong></summary>

| HTML attribute | Type | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `query` | `string` | `""` | Initial search query (`>= min-chars` triggers search mode) |
| `entity` | `"all" \| "strain" \| "plasmid"` | `"all"` | Initial entity tab |
| `group` | `"all" \| "regular" \| "gwdi" \| "bacterial" \| "goldenbraid"` | `"all"` | Initial sub-group filter |
| `only-in-stock` | `boolean` | `false` | Show only available stocks |
| `view` | `"list" \| "table"` | `"list"` | Card list or dense table presentation |
| `page-size` | `number` | `20` | Items fetched per browse batch |
| `heading` | `string` | `""` | Optional heading above the toolbar |
| `show-search` | `boolean` | `false` | Render built-in debounced filter input |
| `show-filters` | `boolean` | `false` | Render entity, sub-group, and availability pills |
| `show-view-switcher` | `boolean` | `false` | Render `List` / `Table` toggle |
| `search-box` | `string` | `""` | CSS selector linking a `<dcr-search-box>` on the same page |
| `sync-url` | `boolean` | `false` | Sync `?q=`, `?entity=`, `?group=`, and `?in_stock=` with `window.location` |
| `stockcenter-url` | `string` | `"https://dictybase.dev/stockcenter"` | Base Stock Center URL (Option A) |
| `strain-url-template` | `string` | `""` | Custom strain route with `{id}` (Option C) |
| `plasmid-url-template` | `string` | `""` | Custom plasmid route with `{id}` (Option C) |
| `target` | `"_self" \| "_blank"` | `"_self"` | Link target for stock clicks |
| `theme` | `"dicty" \| "nord" \| "dark"` | `"dicty"` | Color palette preset |

</details>

<details>
<summary><strong>Catalog-specific &amp; shared CSS custom properties</strong></summary>

`<dcr-catalog-list>` shares all `--dcr-*` surface, border, accent, radius, and badge tokens documented in **[Search Box Guide](SEARCH_BOX.md#quick-reference)**, plus:

| Token | Default (`theme="dicty"`) | Controls |
| :--- | :--- | :--- |
| `--dcr-catalog-max-width` | `1040px` | Maximum width of the catalog container |
| `--dcr-available-fg` | `#0f766e` | `"Available"` status text color |
| `--dcr-available-dot` | `#10b981` | Green dot color for available stocks |
| `--dcr-unavailable-fg` | `#64748b` | `"Out of stock"` status text color |
| `--dcr-unavailable-dot` | `#94a3b8` | Dot color for out-of-stock items |

</details>

## License

BSD-2-Clause.
