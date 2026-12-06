# dcr-widgets — Architecture & Development

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

Internal architecture, pure `fp-ts` / `monocle-ts` pipelines, Shadow DOM styling bridge, bundle setup, and local development guide for `dcr-widgets`. Looking to embed widgets on an external site or portal? See **[README.md](../README.md)**, **[Search Box Guide](SEARCH_BOX.md)**, **[Catalog List Guide](CATALOG_LIST.md)**, or **[Advanced Integration](ADVANCED_INTEGRATION.md)**.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Functional architecture](#functional-architecture)
  - [Shared combinators](#shared-combinators)
  - [URL resolvers](#url-resolvers)
  - [Optics and state endomorphisms](#optics-and-state-endomorphisms)
  - [GraphQL TaskEither pipeline](#graphql-taskeither-pipeline)
  - [Pure Lit view and effect boundary](#pure-lit-view-and-effect-boundary)
  - [Shadow DOM style and event boundary](#shadow-dom-style-and-event-boundary)
- [Build outputs](#build-outputs)
- [Project Structure](#project-structure)
- [Development](#development)
- [License](#license)

## Prerequisites

- [Node.js](https://nodejs.org/) 18+ (24.x recommended)
- [Yarn](https://classic.yarnpkg.com/) `1.22.19` (`corepack yarn`)
- [TypeScript](https://www.typescriptlang.org/) `^5.7.0`
- [Vite](https://vite.dev/) `7.x` & [Vitest](https://vitest.dev/) `4.x` (`jsdom` environment)
- [Lit](https://lit.dev/) `^3.3.3` & [Tailwind CSS](https://tailwindcss.com/) `^4.3.5` (`@tailwindcss/vite`)
- [fp-ts](https://gcanti.github.io/fp-ts/) `^2.16.9` & [monocle-ts](https://gcanti.github.io/monocle-ts/) `^2.3.13`

## Functional architecture

`dcr-widgets` separates pure algebraic domain logic from the Web Component lifecycle. Decoding, URL resolution, state transitions, keyboard routing, and template rendering are written as pure `fp-ts` and `monocle-ts` functions, while timers, `AbortController`, `fetch`, global `pointerdown` listeners, and `CustomEvent` dispatches live at the `DcrSearchBoxElement` edge.

![Module architecture and data flow](diagrams/architecture-pipeline.svg)

### Shared combinators

`src/shared/fp.ts` provides a compact, React-free subset of `@dictybase/fp-ts-loom` primitives so standalone Web Component bundles stay small.

> [!TIP]
> **Use when**
> - You need frozen `LoomError<T>` constructors (`constError`), numeric/string predicates (`atLeast`, `below`, `numberEq`, `minStringLength`, `stringEq`), ordered `Option` matchers (`match`), or `separatorMonoid` joins in a widget module.
> - You execute a lazy `Task` or `TaskEither` at an element event/timer edge (`runTask`).
>
> **Use something else when**
> - `fp-ts` already provides the primitive directly (for example `ReadonlyArray.isNonEmpty`, `ReadonlyArray.filterMap`, or `boolean.match`).

- **Typed errors:** `LoomError<T extends string>` (`Readonly<{ type: T; message: string }>`) and `constError(type, message)` returning the same frozen error object on every call.
- **Order and equality predicates:** `atLeast`, `below`, `numberEq`, `minStringLength` (`pipe(atLeast(length), Pcontramap(Ssize))`), and `stringEq`.
- **Ordered `Option` matching:** `Case<A, B>` (`(value: A) => Option<B>`), `matchCase`, `matchConst`, `matchDefault`, and `match(fallback, cases)`. Arms evaluate in order and short-circuit on the first `Some`.
- **Separator monoid:** `separatorMonoid(separator)` and `joinMiddleDot` (`MconcatAll(separatorMonoid(" · "))`), dropping empty strings together with their separator.
- **Task runner:** `runTask<A>(task: Task<A>): Promise<A>` runs a `Task` or `TaskEither` thunk once at the boundary instead of trailing `pipe(...)()`.

**Call:**

```ts
import { constError, joinMiddleDot, match, matchCase, minStringLength } from "../shared/fp"

const missingQuery = constError<string, "ValidationError">(
  "ValidationError",
  "Query is too short",
)

const subtitle = joinMiddleDot(["DBS0236922", ""]) // "DBS0236922"
```

#### Building blocks

- `minStringLength` composes `atLeast(length)` with `Predicate.contramap(string.size)`.
- `match(fallback, cases)` uses `ReadonlyArray.findFirstMap` followed by `Option.getOrElse`.
- `separatorMonoid` filters with `Predicate.not(string.isEmpty)` and joins via `ReadonlyArray.intercalate(string.Monoid)(separator)`.

### URL resolvers

`src/shared/url.ts` resolves strain detail, plasmid detail, and full catalog URLs using `fp-ts/boolean` `match` without imperative branches.

- **Signature:** `resolveStockCenterHref: (stockcenterUrl: string, path: string) => string`
- **Signature:** `applyUrlTemplate: (template: string, params: UrlTemplateParams) => string`
- **Signature:** `resolveStrainHref: (config: DcrUrlConfig, id: string) => string`
- **Signature:** `resolvePlasmidHref: (config: DcrUrlConfig, id: string) => string`
- **Signature:** `resolveCatalogHref: (config: DcrUrlConfig, query: string) => string`

#### Building blocks

- `resolveStockCenterHref` strips trailing slashes from `stockcenterUrl` and leading slashes from `path`.
- `applyUrlTemplate` trims the template string and substitutes `{id}` and `{query}` with `encodeURIComponent`-encoded values.
- `hasTemplate` checks `pipe(template, Strim, Ssize) > 0`; each resolver uses `boolean.match` to choose Option A (`resolveStockCenterHref`) when blank or Option C (`applyUrlTemplate`) when present.

### Optics and state endomorphisms

`src/widgets/search-box/optics.ts` derives `monocle-ts` lenses over `SearchBoxState`, and `src/widgets/search-box/state.ts` composes immutable state transitions and keyboard routing.

- **Lenses (`optics.ts`):** `inputValueLens`, `searchTermLens`, `isOpenLens`, `activeIndexLens`, `statusLens`, `suggestionsLens`, and `errorMessageLens` from `Lens.id<SearchBoxState>()`.
- **State transitions (`state.ts`):** `applyInputChange(minChars, nextValue)`, `applyClearInput`, `applyFocusInput(minChars)`, `applyCloseDropdown`, `applyDebounceStart(searchTerm)`, `applySuggestionsLoaded(suggestions)`, `applySuggestionsError(message)`, and `isDropdownVisible(state, minChars)`.
- **Keyboard & IME reducer (`stepKeyDown`):**

  **Signature:** `stepKeyDown: (input: KeyStepInput) => KeyStepOutcome`

  Uses `match<KeyStepInput, KeyStepOutcome>` with ordered `matchCase` arms:
  1. `Enter` while `isComposing` or `keyCode === 229` -> `preventDefault: true`, no action (IME guard).
  2. `Escape` -> closes dropdown (`applyCloseDropdown`).
  3. Closed + `ArrowDown` + non-empty `navItems` -> opens dropdown at index `0`.
  4. Open + `ArrowDown` + non-empty `navItems` -> increments `activeIndex` clamped to `navItems.length - 1`.
  5. Open + `ArrowUp` + non-empty `navItems` -> decrements `activeIndex` clamped to `-1`.
  6. Open + `Enter` + `activeIndex >= 0` -> looks up item via `ReadonlyArray.lookup`, closes dropdown, emits `{ kind: "select", item }`.
  7. `Enter` + trimmed query meeting `minChars` -> closes dropdown, emits `{ kind: "submit", query }`.

### GraphQL TaskEither pipeline

`src/widgets/search-box/graphql.ts` queries `ListStockSuggestions` over native `fetch` (avoiding Apollo Client bundle overhead) and validates untrusted JSON payloads with `Option` and `Either`.

- **Signature:** `fetchStockSuggestions: (params: FetchSuggestionsParams) => TE.TaskEither<LoomError<"NetworkError" | "HttpError" | "GraphqlError" | "DecodeError">, ReadonlyArray<StockSuggestion>>`
- **Signature:** `decodeSuggestionsPayload: (raw: unknown) => Either<LoomError<"GraphqlError" | "DecodeError">, ReadonlyArray<StockSuggestion>>`
- **Signature:** `formatFieldLabel: (rawField: string) => string`
- **Signature:** `buildNavItems: (params: BuildNavItemsParams) => ReadonlyArray<NavItem>`

#### Building blocks

- `fetchStockSuggestions` sequences `TE.tryCatch` (`fetch` with `AbortSignal`), HTTP `response.ok` guard (`HttpError`), `response.json()` (`DecodeError`), and `TE.flatMapEither(decodeSuggestionsPayload)`.
- `toFetchError` detects `DOMException` with `name === "AbortError"` vs general network failures.
- `decodeSuggestionsPayload` checks `errors[0].message` first (`GraphqlError`), then walks `data.listStockSuggestions.suggestions` and filters valid `STRAIN` / `PLASMID` items via `ReadonlyArray.filterMap(decodeSuggestionItem)`.
- `buildNavItems` partitions `STRAIN` and `PLASMID` suggestions (`RAtakeLeft(DISPLAY_LIMIT)` with `DISPLAY_LIMIT = 4`), sets `showTopDivider: true` on the first plasmid when strains are present, and appends the `CatalogFooterNavItem` when at least one entity item exists.

### Pure Lit view and effect boundary

- **Pure view (`src/widgets/search-box/view.ts` & `src/widgets/catalog-list/view.ts`):** `renderSearchBoxView` and `renderCatalogListView` map read-only view-model records to Lit `TemplateResult` values. `src/shared/format-bio.ts` recursively parses whitelisted `<i>`, `<b>`, `<sup>`, and `<sub>` biological markup into safe Lit templates without raw HTML injection.
- **Tailwind CSS v4 Shadow DOM styling (`src/shared/theme.css`, `src/widgets/*/styles.css`):** Each widget stylesheet imports Tailwind v4 `theme.css` + `utilities.css`, bridges `--dcr-*` CSS custom properties (including `--dcr-available-*` / `--dcr-unavailable-*`) via `@theme inline`, and attaches via `?inline` + `unsafeCSS`.
- **Element edges (`DcrSearchBoxElement` & `DcrCatalogListElement`):** Manage `#debounceTimer` and `#abortController` via `Option`, run `TaskEither` queries through `runTask`, handle zero-JS `search-box` event binding and `sync-url` query synchronization (`DcrCatalogListElement`), and dispatch cancelable `CustomEvent`s before invoking `navigateHandler`.

### Shadow DOM style and event boundary

`DcrSearchBoxElement` renders inside an open Shadow Root (`mode: "open", delegatesFocus: true`), isolating host global CSS (`input`, `button`, `a`) from the widget's internal Tailwind v4 stylesheet while preserving explicit styling and event contracts across the boundary:

![Shadow DOM style and event boundary](diagrams/shadow-dom-boundary.svg)

- **Blocked host CSS:** Global element selectors on the host document cannot penetrate the Shadow Root, and Tailwind utilities compiled into `stylesText` stay scoped inside the widget.
- **Explicit styling contracts:** Host stylesheets configure appearance through inherited `--dcr-*` CSS custom properties and the 12 `part="..."` attributes rendered in `view.ts`.
- **Composed DOM events:** `dcr-select` and `dcr-submit` are created with `bubbles: true, composed: true, cancelable: true` so host listeners receive them above the Shadow Root and can suppress `navigateHandler` with `event.preventDefault()`.

## Build outputs

Three Vite library configs emit standalone ES module bundles into `dist/`:

| Config | Entrypoint | Output | `emptyOutDir` | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `vite.config.ts` | `src/index.ts` | `dist/dcr-widgets.js` | `true` | Full widget suite bundle |
| `vite.search-box.config.ts` | `src/widgets/search-box/index.ts` | `dist/dcr-search-box.js` | `false` | Standalone `<dcr-search-box>` bundle |
| `vite.catalog-list.config.ts` | `src/widgets/catalog-list/index.ts` | `dist/dcr-catalog-list.js` | `false` | Standalone `<dcr-catalog-list>` bundle |

Both dev and preview servers enable `cors: true` in `vite.config.ts` for cross-origin embed testing.

## Project Structure

```text
dcr-widgets/
├── docs/
│   ├── ADVANCED_INTEGRATION.md                       # Shadow Parts, search tuning, FOUC guard, and framework/SPA integration
│   ├── ARCHITECTURE.md                               # Maintainer architecture, functional modules & dev CLI guide
│   ├── CATALOG_LIST.md                               # <dcr-catalog-list> integrator guide & zero-JS search pairing
│   ├── SEARCH_BOX.md                                 # <dcr-search-box> integrator guide
│   └── diagrams/                                     # Annotated SVG diagrams for guides
│       ├── architecture-pipeline.svg
│       ├── bundle-choice.svg
│       ├── catalog-brand-skinning.svg
│       ├── catalog-events-flow.svg
│       ├── catalog-list-overview.svg
│       ├── catalog-option-linked-search.svg
│       ├── catalog-option-show-search.svg
│       ├── catalog-option-sync-url.svg
│       ├── catalog-shadow-parts.svg
│       ├── catalog-slice-goldenbraid-table.svg
│       ├── catalog-slice-gwdi-cards.svg
│       ├── catalog-themes-comparison.svg
│       ├── catalog-url-option-a.svg
│       ├── catalog-url-option-c.svg
│       ├── css-tokens-skinning.svg
│       ├── custom-tag-registration.svg
│       ├── events-spa-routing.svg
│       ├── fouc-progressive-upgrade.svg
│       ├── hero-and-backdrop.svg
│       ├── quick-start-live.svg
│       ├── runtime-states-and-tuning.svg
│       ├── search-skin-auto-dark.svg
│       ├── search-skin-editorial.svg
│       ├── search-url-option-a.svg
│       ├── search-url-option-c.svg
│       ├── shadow-dom-boundary.svg
│       ├── shadow-parts-map.svg
│       ├── sizes-comparison.svg
│       ├── themes-comparison.svg
│       └── url-routing-options.svg
├── src/
│   ├── shared/
│   │   ├── __tests__/
│   │   │   └── formatBio.test.ts                     # Unit tests for biological entity & markup formatting
│   │   ├── format-bio.ts                             # XSS-safe <i>, <b>, <sup>, <sub> & entity Lit formatter
│   │   ├── fp.ts                                     # LoomError, constError, predicates, matchCase/match, separatorMonoid, runTask
│   │   ├── theme.css                                 # Shadow DOM :host reset and --dcr-* tokens for dicty, nord, and dark themes
│   │   └── url.ts                                    # Option A base URL and Option C {id}/{query} template resolvers
│   ├── widgets/
│   │   ├── catalog-list/
│   │   │   ├── __tests__/
│   │   │   │   └── dcrCatalogList.test.ts            # Vitest + Testing Library browse/search, filter, view, and search-box tests
│   │   │   ├── dcr-catalog-list.ts                   # DcrCatalogListElement boundary, search-box binding & sync-url
│   │   │   ├── graphql.ts                            # SearchStocks, StrainList & PlasmidListFilter TaskEither clients
│   │   │   ├── index.ts                              # Standalone <dcr-catalog-list> entrypoint & exports
│   │   │   ├── optics.ts                             # monocle-ts lenses for CatalogListState
│   │   │   ├── state.ts                              # Pure CatalogListState transitions, normalizers & selectors
│   │   │   ├── styles.css                            # Tailwind CSS v4 @theme inline bridge & card/table rules
│   │   │   ├── types.ts                              # Public/internal catalog types & default constants
│   │   │   └── view.ts                               # Pure CatalogViewModel -> Lit card/table/filter/pager renderer
│   │   └── search-box/
│   │       ├── __tests__/
│   │       │   └── dcrSearchBox.test.ts              # Vitest + Testing Library Shadow DOM, URL, keyboard/IME, and error fallback tests
│   │       ├── dcr-search-box.ts                     # DcrSearchBoxElement Custom Element boundary & registerDcrSearchBox
│   │       ├── graphql.ts                            # ListStockSuggestions TaskEither client, Option/Either decoders, buildNavItems
│   │       ├── index.ts                              # Standalone <dcr-search-box> entrypoint & public type/constant exports
│   │       ├── optics.ts                             # monocle-ts lenses for SearchBoxState
│   │       ├── state.ts                              # Pure SearchBoxState updaters & stepKeyDown keyboard/IME reducer
│   │       ├── styles.css                            # Tailwind CSS v4 @theme inline bridge & Shadow DOM surface rules
│   │       ├── types.ts                              # Public/internal types, tag name, and default constants
│   │       └── view.ts                               # Pure ViewModel -> Lit TemplateResult renderer with Shadow Parts & ARIA combobox
│   ├── index.ts                                      # Full widget bundle barrel entrypoint
│   └── vite-env.d.ts                                 # TypeScript ambient module declaration for *.css?inline
├── index.html                                        # Local Vite playground (search-box & catalog-list demos)
├── package.json                                      # Scripts and dependencies (Lit 3, Tailwind v4, fp-ts, monocle-ts)
├── README.md                                         # Suite overview & entry portal
├── setup.ts                                          # Vitest @testing-library/jest-dom setup
├── tsconfig.json                                     # Strict bundler TypeScript configuration
├── vite.catalog-list.config.ts                       # Vite ES library build -> dist/dcr-catalog-list.js
├── vite.config.ts                                    # Vite ES library build -> dist/dcr-widgets.js
├── vite.search-box.config.ts                         # Vite ES library build -> dist/dcr-search-box.js
└── vitest.config.ts                                  # Vitest + jsdom test runner configuration
```

## Development

Run all workspace tasks with Yarn (`corepack yarn`):

```bash
# Install dependencies
corepack yarn install

# Start the local playground at http://localhost:5174
corepack yarn dev

# Build all three ES module bundles (dist/dcr-widgets.js, dist/dcr-search-box.js, and dist/dcr-catalog-list.js)
corepack yarn build

# Preview built bundles locally at http://127.0.0.1:4174
corepack yarn preview

# Run Vitest unit & component tests
corepack yarn test

# Type-check with TypeScript (tsc --noEmit)
corepack yarn typecheck

# Lint with Oxlint
corepack yarn oxlint
```

## License

BSD-2-Clause.
