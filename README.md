# `dcr-widgets`

Private repository of standalone, Shadow-DOM-encapsulated Dicty Community Resource (DCR) Web Components built with **Lit 3** and **Tailwind CSS v4**. Designed to be hosted as static ES module bundles on a CDN / dictyBase URL and embedded on any website with a single `<script type="module">` tag.

## Build Outputs (`dist/`)

- `dist/dcr-widgets.js` — registers all DCR widgets in this repository.
- `dist/dcr-search-box.js` — standalone bundle containing only `<dcr-search-box>`.

## Embedding `<dcr-search-box>`

```html
<script type="module" src="https://your-cdn-or-mirror/dcr-widgets.js"></script>

<!-- Default green/teal dictyBase theme -->
<dcr-search-box show-hero></dcr-search-box>
```

## Destination Link Configuration (Option A + Option C)

### Option A — Swap the Base URL

```html
<dcr-search-box
  stockcenter-url="https://dictybase.org/stockcenter"
  target="_blank"
></dcr-search-box>
```

### Option C — Custom URL Templates

Override individual route shapes with `{id}` and `{query}` placeholders; any omitted template falls back to `stockcenter-url`:

```html
<dcr-search-box
  strain-url-template="https://mylab.edu/reagents?strain={id}"
  plasmid-url-template="https://mylab.edu/reagents?plasmid={id}"
  catalog-url-template="https://mylab.edu/reagents?search={query}"
></dcr-search-box>
```

## Themes, Sizes, Tokens & Events

- `theme`: `"dicty"` *(default green)*, `"nord"`, or `"dark"`
- `size`: `"lg"` *(70px)*, `"md"` *(48px)*, or `"sm"` *(38px)*
- CSS custom properties: `--dcr-max-width`, `--dcr-radius`, `--dcr-accent`, `--dcr-accent-hover`, `--dcr-active-bg`, `--dcr-surface`, `--dcr-ink`, `--dcr-muted`, `--dcr-border`, `--dcr-ring`
- Shadow parts (`::part(...)`): `hero`, `form`, `bar`, `input`, `clear`, `submit`, `dropdown`, `item`, `badge-strain`, `badge-plasmid`, `footer-link`, `backdrop`
- Cancelable DOM events (`bubbles: true, composed: true`): `dcr-select` (`{ item, href, query }`) and `dcr-submit` (`{ query, href }`)

## Commands

```sh
corepack yarn install
corepack yarn dev
corepack yarn build
corepack yarn oxlint
corepack yarn typecheck
corepack yarn test
```
