# `<dcr-search-box>` — Integrator Guide

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Drop-in Dicty Stock Center autocomplete search bar. Add one `<script type="module">` tag to let visitors search strains and plasmids with grouped dropdown suggestions, keyboard navigation, and direct links to stock pages.

Looking for full catalog browsing, filters, or pairing search with a results list? See **[Catalog List Guide](CATALOG_LIST.md)** or return to the **[Suite Overview](../README.md)**.

## Table of Contents

- [Quick start](#quick-start)
- [Add a landing hero, backdrop, and custom placeholder](#add-a-landing-hero-backdrop-and-custom-placeholder)
- [Fit heroes, cards, and compact navbars](#fit-heroes-cards-and-compact-navbars)
- [Switch between dicty, nord, and dark themes](#switch-between-dicty-nord-and-dark-themes)
- [Point results at your own URLs](#point-results-at-your-own-urls)
- [Match your brand with CSS custom properties](#match-your-brand-with-css-custom-properties)
- [Advanced integration](#advanced-integration)
- [Quick reference](#quick-reference)
- [License](#license)

## Quick start

Paste two lines into any HTML page, CMS block, or static site (use `dcr-search-box.min.js` alone, or `dcr-widgets.min.js` if you also embed `<dcr-catalog-list>` on the same page):

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-search-box.min.js"></script>

<dcr-search-box></dcr-search-box>
```

**What your visitors see when they type `sadA`:**

![Default dcr-search-box with live grouped results](diagrams/quick-start-live.svg)

Each interaction happens out of the box with zero extra JavaScript:

1. **Idle until ready:** Nothing is fetched until the visitor types at least 3 non-space characters, then pauses briefly (`400ms`).
2. **Clear & loading feedback:** A clear (`×`) button appears as soon as the input has text, and the submit button turns into a spinner while results load.
3. **Grouped results:** Up to 4 matching **STRAIN** rows appear first, separated by a stronger divider from up to 4 matching **PLASMID** rows, each showing its stock ID and matched field (`Genotype`, `Synonym`, `Plasmid name`).
4. **Catalog footer & keyboard navigation:** Arrow keys (`↑` / `↓`) highlight rows with a left teal accent bar, `Enter` opens the highlighted row or submits the full catalog search, and `Escape` or clicking outside closes the dropdown.

Need to adjust the character threshold, pause timing, GraphQL endpoint, or loading transition? See **[Search tuning and loading](ADVANCED_INTEGRATION.md#search-tuning-and-loading)**.

## Add a landing hero, backdrop, and custom placeholder

By default, `<dcr-search-box>` renders only the search bar so it drops cleanly into existing layouts. Add `show-hero`, `backdrop`, and `placeholder` when the widget is the centerpiece of a dedicated catalog or resource landing page.

> [!TIP]
> **Use when**
> - You are embedding the search bar on a standalone Stock Center landing page or portal home section (`show-hero`).
> - You want the rest of the page to dim gently while the suggestions listbox is open (`backdrop`).
> - Your audience expects domain-specific prompt wording (`placeholder`).
>
> **Use something else when**
> - Your page already provides its own heading and section framing: omit `show-hero` and render only the bar.

**Example — standalone catalog landing section:**

```html
<dcr-search-box
  show-hero
  backdrop
  placeholder="Search gene, strain ID, or plasmid…"
></dcr-search-box>
```

**What changes visually:**

![Default bare bar versus show-hero, backdrop, and custom placeholder](diagrams/hero-and-backdrop.svg)

1. `show-hero` inserts the `"DICTY STOCK CENTER — Explore the Catalog"` header block directly above the search bar.
2. `backdrop` renders a subtle translucent overlay behind the open dropdown so suggestions stand out against busy page content; clicking the overlay closes the dropdown.
3. `placeholder` replaces the default `"Enter 3 or more characters to search strains and plasmids"` prompt.

## Fit heroes, cards, and compact navbars

Set `size` to scale bar height, input font size, clear button, and submit button together without overriding individual pixel measurements.

> [!TIP]
> **Use when**
> - **`size="lg"` (default, `70px`):** full-width hero sections and dedicated search landing pages.
> - **`size="md"` (`48px`):** documentation pages, dashboard cards, and side panels.
> - **`size="sm"` (`38px`):** compact top navigation bars and toolbars.
>
> **Use something else when**
> - You only want to narrow or widen the bar horizontally while keeping the same height: set `--dcr-max-width` in CSS instead of changing `size`.

**Examples — three placements on one site:**

```html
<!-- 1. Hero banner (70px, default) -->
<dcr-search-box size="lg" show-hero></dcr-search-box>

<!-- 2. Sidebar card or guide page (48px) -->
<dcr-search-box size="md"></dcr-search-box>

<!-- 3. Compact site navbar (38px) -->
<dcr-search-box
  size="sm"
  placeholder="Quick stock lookup…"
></dcr-search-box>
```

**What changes visually:**

![Size comparison across lg, md, and sm](diagrams/sizes-comparison.svg)

## Switch between dicty, nord, and dark themes

Set `theme` to switch the entire color palette—surface, borders, text, focus ring, active selection bar, strain/plasmid pills, and backdrop tint—in one attribute.

> [!TIP]
> **Use when**
> - **`theme="dicty"` (default):** dictyBase green/teal pages and light lab portals.
> - **`theme="nord"`:** slate-gray and Arctic-blue documentation sites or analytical tools.
> - **`theme="dark"`:** dark headers, dark-mode dashboards, and night themes.
>
> **Use something else when**
> - Your site toggles between light and dark themes dynamically: update the `theme` attribute via JavaScript (`el.setAttribute("theme", isDark ? "dark" : "dicty")`) or override the `--dcr-*` CSS tokens inside a media query or `.dark` class.

**Examples — matching light, Nord, and dark host containers:**

```html
<!-- Default dictyBase teal on a light page -->
<dcr-search-box theme="dicty"></dcr-search-box>

<!-- Cool slate/blue Nord palette -->
<dcr-search-box theme="nord"></dcr-search-box>

<!-- Dark teal palette inside a dark header or card -->
<section style="background: #0d211d; padding: 24px;">
  <dcr-search-box theme="dark"></dcr-search-box>
</section>
```

**What changes visually:**

![Built-in themes: dicty, nord, and dark](diagrams/themes-comparison.svg)

## Point results at your own URLs

Out of the box, clicking a strain, plasmid, or `"See all search results"` link navigates in the same tab to `https://dictybase.dev/stockcenter`. You have two ways to redirect those links without writing JavaScript:

> [!TIP]
> **Use when**
> - **Option A (`stockcenter-url`):** your target deployment uses standard Stock Center routes (`/strains/{id}`, `/plasmids/{id}`, `/catalog?q={query}`) under a different domain or subpath.
> - **Option C (`*-url-template`):** your portal or lab inventory uses custom query parameters or routes such as `/stocks?strain={id}` or `/find?term={query}`.
>
> **Use something else when**
> - You want `"See all search results"` or `Enter` to update an embedded `<dcr-catalog-list>` on the same page: see **[Combine with `<dcr-search-box>` (Zero JS)](CATALOG_LIST.md#combine-with-dcr-search-box-zero-js)**.
> - You want a Single-Page Application router to handle navigation in memory without a page reload: see **[Frameworks and SPA routers](ADVANCED_INTEGRATION.md#frameworks-and-spa-routers)**.

### Option A: swap the base URL and open in a new tab

```html
<dcr-search-box
  stockcenter-url="https://dictybase.org/stockcenter"
  target="_blank"
></dcr-search-box>
```

**What changes on click or Enter:**

![Option A base URL rewrite and target=_blank new-tab navigation](diagrams/search-url-option-a.svg)

### Option C: override specific URL shapes with `{id}` and `{query}`

```html
<dcr-search-box
  strain-url-template="https://mylab.edu/reagents?strain={id}"
  plasmid-url-template="https://mylab.edu/reagents?plasmid={id}"
  catalog-url-template="https://mylab.edu/reagents?search={query}"
></dcr-search-box>
```

**What changes on click or Enter:**

![Option C custom {id} and {query} URL templates](diagrams/search-url-option-c.svg)

### Mix Option C overrides with Option A fallback

Any omitted `*-url-template` falls back automatically to `stockcenter-url`:

```html
<!-- Custom strain & catalog search pages; plasmids still route to mirror.dictybase.org -->
<dcr-search-box
  stockcenter-url="https://mirror.dictybase.org/stock"
  strain-url-template="https://mylab.edu/stocks?strain={id}"
  catalog-url-template="https://mylab.edu/stocks?search={query}"
></dcr-search-box>
```

**What changes on click or Enter:**

![Option C URL overrides with Option A fallback for omitted templates](diagrams/url-routing-options.svg)

## Match your brand with CSS custom properties

Every visual token inside `<dcr-search-box>` reads a `--dcr-*` CSS custom property from your stylesheet before falling back to the active `theme`.

> [!TIP]
> **Use when**
> - You want to change colors, widths, border radii, focus rings, shadows, fonts, or badge palettes across the whole widget consistently.
>
> **Use something else when**
> - You want to tweak padding, typography, or borders on one specific inner element: see **[Shadow Parts](ADVANCED_INTEGRATION.md#shadow-parts)**.

### Recipe 1: Pill-shaped royal-blue site header

```html
<style>
  dcr-search-box.brand-header {
    --dcr-max-width: 520px;
    --dcr-radius: 9999px;
    --dcr-btn-radius: 9999px;
    --dcr-dropdown-radius: 18px;
    --dcr-accent: #1d4ed8;
    --dcr-accent-hover: #1e40af;
    --dcr-active-bg: #eff6ff;
    --dcr-hover-bg: #f8fafc;
    --dcr-ring: rgba(29, 78, 216, 0.22);
    --dcr-strain-bg: #dbeafe;
    --dcr-strain-fg: #1e40af;
    --dcr-strain-border: #93c5fd;
    --dcr-plasmid-bg: #f3e8ff;
    --dcr-plasmid-fg: #6b21a8;
    --dcr-plasmid-border: #d8b4fe;
  }
</style>

<dcr-search-box class="brand-header" size="md"></dcr-search-box>
```

**What changes visually:**

![Customizing appearance with --dcr-* CSS custom properties](diagrams/css-tokens-skinning.svg)

### Recipe 2: Warm editorial card skin with custom typography

```html
<style>
  dcr-search-box.editorial-card {
    --dcr-font-family: "Georgia", serif;
    --dcr-surface: #fffdf8;
    --dcr-strip: #f5efe2;
    --dcr-border: #e2d5bd;
    --dcr-ink: #2c241b;
    --dcr-muted: #786b59;
    --dcr-accent: #9a3412;
    --dcr-accent-hover: #7c2d12;
    --dcr-active-bg: #ffedd5;
    --dcr-hero-eyebrow: #9a3412;
    --dcr-hero-title: #2c241b;
    --dcr-hero-subtitle: #6b5e4e;
  }
</style>

<dcr-search-box class="editorial-card" show-hero></dcr-search-box>
```

**What changes visually:**

![Warm editorial card skin with custom Georgia serif typography](diagrams/search-skin-editorial.svg)

### Recipe 3: Automatic light/dark adaptation via media query

```html
<style>
  @media (prefers-color-scheme: dark) {
    dcr-search-box.auto-scheme {
      --dcr-surface: #132d28;
      --dcr-strip: #0f2420;
      --dcr-ink: #eef6f4;
      --dcr-muted: #9cb5af;
      --dcr-border: #264a43;
      --dcr-accent: #149688;
      --dcr-active-bg: #1c4039;
      --dcr-hover-bg: #173630;
    }
  }
</style>

<dcr-search-box class="auto-scheme"></dcr-search-box>
```

**What changes visually:**

![Automatic light and dark switching with prefers-color-scheme](diagrams/search-skin-auto-dark.svg)

## Advanced integration

Ready to go beyond drop-in HTML attributes and CSS variables? See **[ADVANCED_INTEGRATION.md](ADVANCED_INTEGRATION.md)** for:

- **[Shadow Parts (`::part(...)`)](ADVANCED_INTEGRATION.md#shadow-parts)** — target individual inner elements such as the input, hero, dropdown, or strain and plasmid badges.
- **[Search tuning and loading](ADVANCED_INTEGRATION.md#search-tuning-and-loading)** — configure `min-chars`, `debounce-ms`, `graphql-url`, offline fallback behavior, `:not(:defined)` FOUC prevention, and custom tag names.
- **[Frameworks and SPA routers](ADVANCED_INTEGRATION.md#frameworks-and-spa-routers)** — wire `dcr-select`, `dcr-submit`, and `navigateHandler` into React, Next.js, Astro, or vanilla JavaScript SPAs.

## Quick reference

<details>
<summary><strong>Everyday HTML attributes (10 attributes)</strong></summary>

| HTML attribute | Type | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `stockcenter-url` | `string` | `"https://dictybase.dev/stockcenter"` | Base Stock Center URL (Option A) |
| `strain-url-template` | `string` | `""` *(falls back to `stockcenter-url`)* | Custom strain route with `{id}` (Option C) |
| `plasmid-url-template` | `string` | `""` *(falls back to `stockcenter-url`)* | Custom plasmid route with `{id}` (Option C) |
| `catalog-url-template` | `string` | `""` *(falls back to `stockcenter-url`)* | Custom search route with `{query}` (Option C) |
| `placeholder` | `string` | `"Enter 3 or more characters to search strains and plasmids"` | Input prompt text |
| `target` | `"_self" \| "_blank"` | `"_self"` | Navigation target for result links |
| `theme` | `"dicty" \| "nord" \| "dark"` | `"dicty"` | Color palette preset |
| `size` | `"lg" \| "md" \| "sm"` | `"lg"` | Bar height (`70px` / `48px` / `38px`) and typography scale |
| `show-hero` | `boolean` | `false` | Show `"Dicty Stock Center — Explore the Catalog"` banner |
| `backdrop` | `boolean` | `false` | Dim the viewport behind the open dropdown |

</details>

<details>
<summary><strong>CSS custom properties (28 <code>--dcr-*</code> tokens and default values)</strong></summary>

| Token | Default (`theme="dicty"`) | Controls |
| :--- | :--- | :--- |
| `--dcr-font-family` | `inherit` | Widget font stack |
| `--dcr-max-width` | `760px` | Maximum container width |
| `--dcr-radius` | `12px` | Search bar corner radius |
| `--dcr-btn-radius` | `8px` | Submit button corner radius |
| `--dcr-dropdown-radius` | `12px` | Results listbox corner radius |
| `--dcr-surface` | `#ffffff` | Search bar and dropdown background |
| `--dcr-strip` | `#f1f6f4` | Catalog footer strip background |
| `--dcr-ink` | `#16302b` | Primary input text color |
| `--dcr-muted` | `#5a6a66` | Placeholder, clear icon, and subtitle text |
| `--dcr-border` | `#d7e5e0` | Bar, dropdown, and row divider borders |
| `--dcr-accent` | `#0b746a` | Submit button, focus border, option titles, active indicator |
| `--dcr-accent-hover` | `#0a4f47` | Submit button hover/border & active footer text |
| `--dcr-accent-fg` | `#ffffff` | Submit button icon color |
| `--dcr-active-bg` | `#dcefea` | Keyboard/active row background |
| `--dcr-hover-bg` | `#f1f6f4` | Row & clear-button hover background |
| `--dcr-ring` | `rgba(11, 116, 106, 0.18)` | Focus-within halo color |
| `--dcr-bar-shadow` | `0 4px 18px rgba(10, 79, 71, 0.08)` | Search bar elevation shadow |
| `--dcr-dropdown-shadow` | `0 18px 42px rgba(23, 33, 29, 0.14)` | Dropdown popover elevation shadow |
| `--dcr-backdrop` | `rgba(10, 79, 71, 0.32)` | Full-screen backdrop overlay color |
| `--dcr-strain-bg` | `#dcefea` | Strain pill background |
| `--dcr-strain-fg` | `#0a4f47` | Strain pill text color |
| `--dcr-strain-border` | `#b7ddd4` | Strain pill border color |
| `--dcr-plasmid-bg` | `#fef3c7` | Plasmid pill background |
| `--dcr-plasmid-fg` | `#8a5b16` | Plasmid pill text color |
| `--dcr-plasmid-border` | `#fde68a` | Plasmid pill border color |
| `--dcr-hero-eyebrow` | `#0b746a` | Hero `"Dicty Stock Center"` eyebrow color |
| `--dcr-hero-title` | `#16302b` | Hero `"Explore the Catalog"` heading color |
| `--dcr-hero-subtitle` | `#5a6a66` | Hero description paragraph color |

</details>

## License

BSD-2-Clause.
