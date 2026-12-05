# dcr-widgets — Advanced Integration

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Advanced customization and application-integration recipes for `<dcr-search-box>`: fine-grained `::part(...)` styling, query threshold and loading tuning, bundler imports, and Single-Page Application router wiring. Looking for everyday `<script type="module">` embedding, themes, sizes, URL options, and `--dcr-*` CSS variables? Start with the **[Integrators Guide](../README.md)**.

## Table of Contents

- [Shadow Parts](#shadow-parts)
- [Search tuning and loading](#search-tuning-and-loading)
- [Frameworks and SPA routers](#frameworks-and-spa-routers)
- [Quick reference](#quick-reference)
- [License](#license)

## Shadow Parts

`<dcr-search-box>` exposes 12 named `::part(...)` targets so host CSS can style individual inner elements directly without colliding with the rest of your page.

> [!TIP]
> **Use when**
> - You want structural or typographic CSS on a single internal element (for example pill badges, extra input padding, hero spacing, or a custom dropdown margin).
>
> **Use something else when**
> - You want to recolor the widget, adjust widths, or change border radii consistently across hover and focus states: see [Match your brand with CSS custom properties](../README.md#match-your-brand-with-css-custom-properties).

![Annotated map of all 12 Shadow Parts on dcr-search-box](diagrams/shadow-parts-map.svg)

**Examples — targeted `::part(...)` overrides:**

```css
/* Round the strain and plasmid badges and add left padding to the input */
dcr-search-box::part(input) {
  padding-left: 0.75rem;
  font-weight: 500;
}

dcr-search-box::part(badge-strain),
dcr-search-box::part(badge-plasmid) {
  border-radius: 9999px;
}

/* Give the landing hero block extra bottom spacing */
dcr-search-box::part(hero) {
  margin-bottom: 2.25rem;
}

/* Offset the suggestions listbox and style the catalog footer link */
dcr-search-box::part(dropdown) {
  margin-top: 0.5rem;
}

dcr-search-box::part(footer-link) {
  letter-spacing: 0.01em;
}
```

## Search tuning and loading

`<dcr-search-box>` handles loading spinners, empty results, rapid-typing request cancellation, CJK/IME composition safety, and offline GraphQL errors automatically—and lets you tune thresholds, endpoints, and upgrade behavior.

![Runtime search states, tuning attributes, and offline fallback](diagrams/runtime-states-and-tuning.svg)

> [!TIP]
> **Use when**
> - You want faster or slower query triggering (`min-chars`, `debounce-ms`), or a staging GraphQL backend (`graphql-url`).
> - You want to hide the unstyled `<dcr-search-box>` tag briefly until the script finishes loading, or register a custom element tag name in a micro-frontend shell.

### Tune query threshold, debounce, and GraphQL endpoint

- **`min-chars`** *(default `3`)*: lower to `2` for short gene prefixes (for example `myo`), or raise to `4` to reduce API traffic.
- **`debounce-ms`** *(default `400`)*: lower to `200` on fast internal networks, or raise to `600` on high-latency links. Stale in-flight requests are aborted automatically as soon as the user types again or clicks clear.
- **`graphql-url`** *(default `https://graphql.dictybase.dev/graphql`)*: point at a staging or private GraphQL mirror. If the GraphQL endpoint ever fails or times out, the widget gracefully renders `"Live suggestions unavailable."` together with a clickable `"Search “…” in Dicty Stock Center →"` fallback link so visitors can still search.

```html
<dcr-search-box
  min-chars="2"
  debounce-ms="250"
  graphql-url="https://staging-graphql.dictybase.org/graphql"
></dcr-search-box>
```

### Prevent flash of un-upgraded content (FOUC)

Add this rule in your page `<head>` to keep the search slot hidden until `<dcr-search-box>` finishes upgrading, with a 2-second keyframe fallback so slow networks never leave the slot permanently invisible:

```css
dcr-search-box:not(:defined) {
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
```

### Register under a custom tag name (micro-frontends)

If your host shell prefers a scoped custom element name, import `registerDcrSearchBox`:

```ts
import { registerDcrSearchBox } from "dcr-widgets"

registerDcrSearchBox("lab-dcr-search")
```

## Frameworks and SPA routers

Without JavaScript listeners, clicking a suggestion or submitting the form follows the resolved URL directly (preserving native browser middle-click, right-click, and `Cmd`/`Ctrl`-click behavior). Inside a Single-Page Application, listen for `dcr-select` and `dcr-submit` and call `event.preventDefault()` to pass navigation to your router.

![Default browser navigation versus SPA router event interception](diagrams/events-spa-routing.svg)

> [!TIP]
> **Use when**
> - Your host app is built with React, Next.js, Astro, or another SPA framework and should transition routes without a full browser reload.
> - You want analytics tracking on selected strains, plasmids, or catalog searches.
>
> **Use something else when**
> - Standard browser link navigation is what you want: omit event listeners and configure [Point results at your own URLs](../README.md#point-results-at-your-own-urls) instead.

### Bundler registration

When using Vite, Webpack, or another bundler, import the package once in your client entry so `<dcr-search-box>` registers automatically (registration is idempotent if imported more than once):

```ts
import "dcr-widgets"
```

### Vanilla JavaScript / plain HTML

```html
<dcr-search-box id="stock-search"></dcr-search-box>

<script type="module">
  import "https://dictybase.org/widgets/dcr-search-box.js"

  const widget = document.querySelector("#stock-search")

  widget.addEventListener("dcr-select", (event) => {
    event.preventDefault()
    const { item, href, query } = event.detail
    console.log("Selected:", item.kind, href, "from query:", query)
    // Example: window.history.pushState({}, "", href)
  })

  widget.addEventListener("dcr-submit", (event) => {
    event.preventDefault()
    const { query, href } = event.detail
    console.log("Submitted query:", query, "→", href)
  })
</script>
```

### React (SPA router integration)

```tsx
import { useEffect, useRef } from "react"
import "dcr-widgets"
import type {
  DcrSearchBoxElement,
  DcrSelectDetail,
  DcrSubmitDetail,
} from "dcr-widgets"

type StockSearchProps = Readonly<{
  onNavigate: (href: string) => void
}>

export function StockSearch({ onNavigate }: StockSearchProps) {
  const ref = useRef<DcrSearchBoxElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const handleSelect = (event: Event) => {
      const customEvent = event as CustomEvent<DcrSelectDetail>
      customEvent.preventDefault()
      onNavigate(customEvent.detail.href)
    }

    const handleSubmit = (event: Event) => {
      const customEvent = event as CustomEvent<DcrSubmitDetail>
      customEvent.preventDefault()
      onNavigate(customEvent.detail.href)
    }

    el.addEventListener("dcr-select", handleSelect)
    el.addEventListener("dcr-submit", handleSubmit)
    return () => {
      el.removeEventListener("dcr-select", handleSelect)
      el.removeEventListener("dcr-submit", handleSubmit)
    }
  }, [onNavigate])

  return (
    <dcr-search-box
      ref={ref}
      theme="nord"
      size="md"
      stockcenter-url="/stockcenter"
    />
  )
}
```

### Next.js / SSR frameworks (client-only loading)

Custom Elements rely on browser globals (`customElements`, `HTMLElement`), so load the bundle dynamically inside `useEffect` in Next.js App Router (`"use client"`):

```tsx
"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import type {
  DcrSearchBoxElement,
  DcrSelectDetail,
  DcrSubmitDetail,
} from "dcr-widgets"

export function ClientStockSearch() {
  const ref = useRef<DcrSearchBoxElement | null>(null)
  const router = useRouter()

  useEffect(() => {
    void import("dcr-widgets")

    const el = ref.current
    if (!el) return

    const onSelect = (event: Event) => {
      const e = event as CustomEvent<DcrSelectDetail>
      e.preventDefault()
      router.push(e.detail.href)
    }

    const onSubmit = (event: Event) => {
      const e = event as CustomEvent<DcrSubmitDetail>
      e.preventDefault()
      router.push(e.detail.href)
    }

    el.addEventListener("dcr-select", onSelect)
    el.addEventListener("dcr-submit", onSubmit)
    return () => {
      el.removeEventListener("dcr-select", onSelect)
      el.removeEventListener("dcr-submit", onSubmit)
    }
  }, [router])

  return <dcr-search-box ref={ref} size="md" />
}
```

In **Astro** (`.astro` page or layout), drop the tag directly into the markup and load the module inside a client `<script>`:

```astro
<dcr-search-box show-hero backdrop theme="dicty"></dcr-search-box>

<script>
  import "dcr-widgets";
</script>
```

### Programmatic `navigateHandler` property

To route every allowed navigation (`dcr-select` and `dcr-submit`) through one callback without cancelling DOM events individually, assign `navigateHandler` directly on the element:

```ts
const searchBox = document.querySelector("dcr-search-box")

if (searchBox) {
  searchBox.navigateHandler = (href, target) => {
    if (target === "_blank") {
      window.open(href, "_blank", "noopener,noreferrer")
      return
    }
    myRouter.navigate(href)
  }
}
```

## Quick reference

<details>
<summary><strong>Tuning attributes, JS properties &amp; programmatic exports</strong></summary>

| HTML attribute | JS property | Type | Default |
| :--- | :--- | :--- | :--- |
| `graphql-url` | `graphqlUrl` | `string` | `"https://graphql.dictybase.dev/graphql"` |
| `debounce-ms` | `debounceMs` | `number` | `400` |
| `min-chars` | `minChars` | `number` | `3` |
| *(JS property only)* | `navigateHandler` | `(href: string, target: "_self" \| "_blank") => void` | `window.location.assign` / `window.open` |

Module exports from `dcr-widgets` (`src/index.ts` and `src/widgets/search-box/index.ts`):
- `DcrSearchBoxElement`, `registerDcrSearchBox(tagName?: string)`
- `DCR_SEARCH_BOX_TAG` (`"dcr-search-box"`), `DEFAULT_GRAPHQL_URL`, `DEFAULT_STOCKCENTER_URL`, `DEFAULT_PLACEHOLDER`, `DEFAULT_DEBOUNCE_MS`, `DEFAULT_MIN_CHARS`, `QUERY_LIMIT` (`12`), `DISPLAY_LIMIT` (`4`)

</details>

<details>
<summary><strong>Shadow Parts (all 12 <code>::part(...)</code> selectors)</strong></summary>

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

</details>

<details>
<summary><strong>Custom events &amp; TypeScript detail payloads</strong></summary>

Both events are dispatched with `bubbles: true`, `composed: true`, and `cancelable: true`:

- **`dcr-select`** (`CustomEvent<DcrSelectDetail>`)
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

- **`dcr-submit`** (`CustomEvent<DcrSubmitDetail>`)
  ```ts
  type DcrSubmitDetail = {
    readonly query: string
    readonly href: string
  }
  ```

</details>

## License

BSD-2-Clause.
