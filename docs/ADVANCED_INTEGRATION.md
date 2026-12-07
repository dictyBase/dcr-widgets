# dcr-widgets — Advanced Integration

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Advanced customization and application-integration recipes for `<dcr-search-box>` and `<dcr-catalog-list>`: fine-grained `::part(...)` styling, query threshold and loading tuning, bundler imports, and Single-Page Application router wiring. Looking for everyday `<script type="module">` embedding? See **[Search Box Guide](SEARCH_BOX.md)**, **[Catalog List Guide](CATALOG_LIST.md)**, or the **[Suite Overview](../README.md)**.

## Table of Contents

- [Shadow Parts](#shadow-parts)
- [Search tuning and loading](#search-tuning-and-loading)
- [Frameworks and SPA routers](#frameworks-and-spa-routers)
- [Quick reference](#quick-reference)
- [License](#license)

## Shadow Parts

Both widgets expose named `::part(...)` targets so host CSS can style individual inner elements directly without colliding with the rest of your page (`12` parts on `<dcr-search-box>`, `27` parts on `<dcr-catalog-list>`).

> [!TIP]
> **Use when**
> - You want structural or typographic CSS on a single internal element (for example pill badges, extra input padding, hero spacing, card borders, or a pill-shaped `"Load more stocks"` button).
>
> **Use something else when**
> - You want to recolor either widget, adjust widths, or change border radii consistently across hover and focus states: see [Match your brand with CSS custom properties](SEARCH_BOX.md#match-your-brand-with-css-custom-properties) and [Catalog List CSS custom properties](CATALOG_LIST.md#match-your-brand-with-css-custom-properties).

### Style `<dcr-search-box>` parts

```html
<style>
  dcr-search-box::part(input) {
    padding-left: 0.75rem;
    font-weight: 500;
  }

  dcr-search-box::part(badge-strain),
  dcr-search-box::part(badge-plasmid) {
    border-radius: 9999px;
  }

  dcr-search-box::part(hero) {
    margin-bottom: 2.25rem;
  }

  dcr-search-box::part(dropdown) {
    margin-top: 0.5rem;
  }

  dcr-search-box::part(footer-link) {
    letter-spacing: 0.01em;
  }
</style>

<dcr-search-box show-hero backdrop></dcr-search-box>
```

![Annotated map of all 12 Shadow Parts on dcr-search-box](diagrams/shadow-parts-map.svg)

### Style `<dcr-catalog-list>` parts

```html
<style>
  dcr-catalog-list::part(card) {
    border-width: 1.5px;
  }

  dcr-catalog-list::part(load-more) {
    border-radius: 9999px;
  }
</style>

<dcr-catalog-list
  heading="Dicty Stock Catalog"
  show-search
  show-filters
  show-view-switcher
></dcr-catalog-list>
```

![Annotated Shadow Parts map on dcr-catalog-list](diagrams/catalog-shadow-parts.svg)

## Search tuning and loading

`<dcr-search-box>` handles loading spinners, empty results, rapid-typing request cancellation, CJK/IME composition safety, and offline GraphQL errors automatically—and lets you tune thresholds, endpoints, and upgrade behavior.

> [!TIP]
> **Use when**
> - You want faster or slower query triggering (`min-chars`, `debounce-ms`), or a staging GraphQL backend (`graphql-url`).
> - You want to hide the unstyled `<dcr-search-box>` or `<dcr-catalog-list>` tag briefly until the script finishes loading, or register a custom element tag name in a micro-frontend shell.

### Tune query threshold, debounce, and GraphQL endpoint

- **`min-chars`** *(default `3`)*: lower to `2` for short gene prefixes (for example `myo`), or raise to `4` to reduce API traffic.
- **`debounce-ms`** *(default `400`)*: lower to `200` on fast internal networks, or raise to `600` on high-latency links. Stale in-flight requests are aborted automatically as soon as the user types again or clicks clear.
- **`graphql-url`** *(default `https://graphql.dictybase.dev/graphql`)*: point at a staging or private GraphQL mirror. If the GraphQL endpoint ever fails or times out, `<dcr-search-box>` renders `"Live suggestions unavailable."` together with a clickable `"Search “…” in Dicty Stock Center →"` fallback link so visitors can still search.

```html
<dcr-search-box
  min-chars="2"
  debounce-ms="250"
  graphql-url="https://staging-graphql.dictybase.org/graphql"
></dcr-search-box>
```

![Runtime search states, tuning attributes, and offline fallback](diagrams/runtime-states-and-tuning.svg)

### Prevent flash of un-upgraded content (FOUC)

Add this rule in your page `<head>` to keep custom widget slots hidden until they finish upgrading, with a 2-second keyframe fallback so slow networks never leave the slot permanently invisible:

```html
<style>
  dcr-search-box:not(:defined),
  dcr-catalog-list:not(:defined) {
    visibility: hidden;
    opacity: 0;
    animation: dcr-defined-fallback 0.2s 2s forwards;
  }

  @keyframes dcr-defined-fallback {
    to {
      visibility: visible;
      opacity: 1;
    }
  }
</style>

<dcr-search-box></dcr-search-box>
```

![Timeline comparing unguarded mount versus :not(:defined) and 2-second fallback](diagrams/fouc-progressive-upgrade.svg)

### Register under a custom tag name (micro-frontends)

If your host shell prefers scoped custom element names, import `registerDcrSearchBox` and `registerDcrCatalogList` and mount your custom tags:

```html
<lab-dcr-search id="nav-search" size="sm"></lab-dcr-search>
<lab-dcr-catalog search-box="#nav-search"></lab-dcr-catalog>

<script type="module">
  import { registerDcrCatalogList, registerDcrSearchBox } from "dcr-widgets"

  registerDcrSearchBox("lab-dcr-search")
  registerDcrCatalogList("lab-dcr-catalog")
</script>
```

![Scoped lab-dcr-search and lab-dcr-catalog micro-frontend custom tags](diagrams/custom-tag-registration.svg)

## Frameworks and SPA routers

Without JavaScript listeners, clicking a suggestion, catalog link, or form submission follows the resolved URL directly (preserving native browser middle-click, right-click, and `Cmd`/`Ctrl`-click behavior). Inside a Single-Page Application, import `"dcr-widgets"` in your client entry, listen for custom widget events with `event.preventDefault()`, or assign `navigateHandler`.

> [!TIP]
> **Use when**
> - Your host app is built with React, Next.js, Astro, or another SPA framework and should transition routes without a full browser reload.
> - You want analytics tracking on selected strains, plasmids, filter toggles, or catalog searches.
>
> **Use something else when**
> - Standard browser link navigation is what you want: omit event listeners and configure [Search Box URLs](SEARCH_BOX.md#point-results-at-your-own-urls) or [Catalog List URLs](CATALOG_LIST.md#point-item-links-at-your-own-urls) instead.

### Intercept `<dcr-search-box>` events or assign `navigateHandler`

In vanilla JavaScript or TypeScript, cancel `dcr-select` and `dcr-submit`—or assign one `navigateHandler` callback to handle both:

```html
<dcr-search-box id="stock-search"></dcr-search-box>

<script type="module">
  import "https://cdn.jsdelivr.net/gh/dictyBase/dcr-widgets@dist/dcr-search-box.min.js"

  const widget = document.querySelector("#stock-search")

  widget.addEventListener("dcr-select", (event) => {
    event.preventDefault()
    const { item, href, query } = event.detail
    window.history.pushState({}, "", href)
    console.log("Selected:", item.kind, href, "from query:", query)
  })

  widget.addEventListener("dcr-submit", (event) => {
    event.preventDefault()
    window.history.pushState({}, "", event.detail.href)
  })

  // Or handle all allowed navigations in one callback (when events are not cancelled):
  // widget.navigateHandler = (href, target) => router.navigate(href, { target })
</script>
```

![Default browser navigation versus SPA router event interception](diagrams/events-spa-routing.svg)

### Intercept `<dcr-catalog-list>` item clicks and filter changes

In React or Next.js (`"use client"`), import `"dcr-widgets"` dynamically inside `useEffect` (since Custom Elements rely on browser globals), intercept `dcr-item-select` for in-app navigation, and subscribe to `dcr-filter-change` for analytics or host state sync:

```tsx
"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import type {
  DcrCatalogListElement,
  DcrFilterChangeDetail,
  DcrItemSelectDetail,
} from "dcr-widgets"

export function ClientCatalogBrowser() {
  const ref = useRef<DcrCatalogListElement | null>(null)
  const router = useRouter()

  useEffect(() => {
    void import("dcr-widgets")

    const el = ref.current
    if (!el) return

    const onItemSelect = (event: Event) => {
      const e = event as CustomEvent<DcrItemSelectDetail>
      e.preventDefault()
      router.push(e.detail.href)
    }

    const onFilterChange = (event: Event) => {
      const e = event as CustomEvent<DcrFilterChangeDetail>
      console.log("Catalog filter updated:", e.detail)
    }

    el.addEventListener("dcr-item-select", onItemSelect)
    el.addEventListener("dcr-filter-change", onFilterChange)
    return () => {
      el.removeEventListener("dcr-item-select", onItemSelect)
      el.removeEventListener("dcr-filter-change", onFilterChange)
    }
  }, [router])

  return (
    <dcr-catalog-list
      ref={ref}
      show-search
      show-filters
      show-view-switcher
      theme="nord"
    />
  )
}
```

![Intercepting dcr-item-select and dcr-filter-change in SPA routers](diagrams/catalog-events-flow.svg)

### Astro and static islands

In **Astro** (`.astro` page or layout), drop the tag directly into markup and load the module inside a client `<script>`:

```astro
<dcr-search-box
  show-hero
  backdrop
  theme="dicty"
  placeholder="Search gene, strain ID, or plasmid…"
></dcr-search-box>

<script>
  import "dcr-widgets";
</script>
```

![Rendered Astro island with hero banner and backdrop](diagrams/hero-and-backdrop.svg)

## Quick reference

<details>
<summary><strong>Tuning attributes, JS properties &amp; programmatic exports</strong></summary>

| HTML attribute | JS property | Type | Default |
| :--- | :--- | :--- | :--- |
| `graphql-url` | `graphqlUrl` | `string` | `"https://graphql.dictybase.dev/graphql"` |
| `debounce-ms` | `debounceMs` | `number` | `400` |
| `min-chars` | `minChars` | `number` | `3` |
| *(JS property only)* | `navigateHandler` | `(href: string, target: "_self" \| "_blank") => void` | `window.location.assign` / `window.open` |

Module exports from `dcr-widgets` (`src/index.ts`, `src/widgets/search-box/index.ts`, and `src/widgets/catalog-list/index.ts`):
- `<dcr-search-box>`: `DcrSearchBoxElement`, `registerDcrSearchBox(tagName?: string)`, `DCR_SEARCH_BOX_TAG`, `DEFAULT_GRAPHQL_URL`, `DEFAULT_STOCKCENTER_URL`, `DEFAULT_PLACEHOLDER`, `DEFAULT_DEBOUNCE_MS`, `DEFAULT_MIN_CHARS`, `QUERY_LIMIT`, `DISPLAY_LIMIT`
- `<dcr-catalog-list>`: `DcrCatalogListElement`, `registerDcrCatalogList(tagName?: string)`, `DCR_CATALOG_LIST_TAG`, `DEFAULT_CATALOG_PLACEHOLDER`, `DEFAULT_PAGE_SIZE`, `SEARCH_FETCH_LIMIT`, `SUMMARY_MAX_CHARS`

</details>

<details>
<summary><strong>Shadow Parts (12 on <code>&lt;dcr-search-box&gt;</code> + 27 on <code>&lt;dcr-catalog-list&gt;</code>)</strong></summary>

#### `<dcr-search-box>`

| Part name | Element | Description |
| :--- | :--- | :--- |
| `backdrop` | `<div>` | Full-viewport overlay rendered when `backdrop` is set and the dropdown is open |
| `hero` | `<header>` | Optional `"Dicty Stock Center — Explore the Catalog"` header (`show-hero`) |
| `form` | `<form role="search">` | Outer search form wrapper |
| `bar` | `<div>` | Flex container holding the input, clear button, and submit button |
| `input` | `<input type="search" role="combobox">` | Autocomplete text input (`#dcr-combobox-input`) |
| `clear` | `<button type="button">` | Clear query button (present only while input is non-empty) |
| `submit` | `<button type="submit">` | Submit search button (shows spinner during active requests) |
| `dropdown` | `<div role="listbox">` | Autocomplete results popover (`#dcr-results-listbox`) |
| `item` | `<a role="option">` | Strain or plasmid suggestion row |
| `badge-strain` | `<span>` | `"strain"` badge inside a strain suggestion row |
| `badge-plasmid` | `<span>` | `"plasmid"` badge inside a plasmid suggestion row |
| `footer-link` | `<a role="option">` | `"See all search results…"` footer link and offline search fallback link |

#### `<dcr-catalog-list>`

| Part name | Element | Description |
| :--- | :--- | :--- |
| `header` | `<div>` | Top row holding `heading` and `view-switcher` |
| `heading` | `<h2>` | Optional catalog title (`heading` attribute) |
| `view-switcher` | `<div>` | `List` / `Table` toggle group (`show-view-switcher`) |
| `view-button` | `<button>` | Individual `List` or `Table` button |
| `search-bar` | `<div>` | Built-in filter search container (`show-search`) |
| `search-input` | `<input type="search">` | Built-in filter search input |
| `search-clear` | `<button>` | Clear button inside `search-bar` |
| `filters` | `<div>` | Entity, sub-group, and availability filter ribbon (`show-filters`) |
| `filter-pill` | `<button>` | Entity and sub-group filter pill |
| `stock-toggle` | `<button>` | `"Available items only"` toggle pill |
| `summary-bar` | `<p>` | Result count / active search summary line |
| `list` | `<div>` | Card stack container (`view="list"`) |
| `card` | `<article>` | Individual stock card |
| `table-container` | `<div>` | Scrollable wrapper around `<table>` (`view="table"`) |
| `table` / `table-head` / `row` | `<table>` / `<thead>` / `<tr>` | Table structure parts (`view="table"`) |
| `item-link` | `<a>` | Clickable strain or plasmid title link |
| `badge-strain` / `badge-plasmid` | `<span>` | `"strain"` / `"plasmid"` entity pill |
| `availability` | `<span>` | `"Available"` / `"Out of stock"` indicator |
| `match-footer` | `<div>` | Matched search field footer inside cards |
| `load-more` | `<button>` | `"Load more stocks"` cursor pagination button |
| `loading` / `empty` / `error` / `retry-button` | `<div>` / `<button>` | Loading skeleton, empty state, and error retry UI |

</details>

<details>
<summary><strong>Custom events &amp; TypeScript detail payloads</strong></summary>

All selection and submission events are dispatched with `bubbles: true`, `composed: true`, and `cancelable: true` (`dcr-filter-change` bubbles and crosses Shadow DOM without cancellation):

- **`dcr-select`** (`<dcr-search-box>`, `CustomEvent<DcrSelectDetail>`)
  ```ts
  type DcrSelectDetail = {
    readonly item:
      | {
          readonly kind: "entity"
          readonly entity: "STRAIN" | "PLASMID"
          readonly id: string
          readonly descriptor: string
          readonly subtitle: string
          readonly href: string
          readonly showTopDivider: boolean
        }
      | {
          readonly kind: "catalogFooter"
          readonly label: string
          readonly href: string
        }
    readonly href: string
    readonly query: string
  }
  ```

- **`dcr-submit`** (`<dcr-search-box>`, `CustomEvent<DcrSubmitDetail>`)
  ```ts
  type DcrSubmitDetail = {
    readonly query: string
    readonly href: string
  }
  ```

- **`dcr-item-select`** (`<dcr-catalog-list>`, `CustomEvent<DcrItemSelectDetail>`)
  ```ts
  type DcrItemSelectDetail = {
    readonly item: CatalogEntry
    readonly id: string
    readonly entity: "STRAIN" | "PLASMID"
    readonly title: string
    readonly inStock: boolean
    readonly href: string
    readonly query: string
  }
  ```

- **`dcr-filter-change`** (`<dcr-catalog-list>`, `CustomEvent<DcrFilterChangeDetail>`)
  ```ts
  type DcrFilterChangeDetail = {
    readonly query: string
    readonly entity: "all" | "strain" | "plasmid"
    readonly group: "all" | "regular" | "gwdi" | "bacterial" | "goldenbraid"
    readonly onlyInStock: boolean
    readonly view: "list" | "table"
  }
  ```

</details>

## License

BSD-2-Clause.
