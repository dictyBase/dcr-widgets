# dcr-widgets — Architecture & Development

[![License](https://img.shields.io/badge/License-BSD%202--Clause-blue.svg)](#license)

This document describes the internal architecture, pure `fp-ts` and `monocle-ts` pipelines, style bridge for the Shadow DOM, bundle setup, and local development commands for `dcr-widgets`. To embed widgets on an external site or portal, refer to **[README.md](../README.md)**, **[Search Box Guide](SEARCH_BOX.md)**, **[Catalog List Guide](CATALOG_LIST.md)**, or **[Advanced Integration](ADVANCED_INTEGRATION.md)**.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Functional architecture](#functional-architecture)
  - [Shared combinators](#shared-combinators)
  - [Shared JSON decoders](#shared-json-decoders)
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

`dcr-widgets` separates pure algebraic domain logic from the Web Component lifecycle. Pure `fp-ts` and `monocle-ts` functions do JSON decode, URL resolution, state transitions, keyboard routing, and Lit template output. Thin `DcrSearchBoxElement` and `DcrCatalogListElement` shells pass timers, `AbortController`, `fetch`, external listeners, and `CustomEvent` dispatches to shared controllers and helpers.

![Module architecture and data flow](diagrams/architecture-pipeline.svg)

### Shared combinators

`src/shared/fp.ts` supplies a compact, React-free subset of `@dictybase/fp-ts-loom` primitives. This subset keeps standalone Web Component bundles small.

> [!TIP]
> **Use when**
> - You must have shared IO guards (`whenIO`, `whenLazyIO`, `optionToIO`), `Endomorphism` folds (`foldEndomorphisms`), ordered `Option` matchers (`match`, `matchRefinement`), or string formatters (`joinMiddleDot`, `formatScreamingSnakeCase`).
> - You run a lazy `IO` or `Task` at an element event or timer boundary (`runIO`, `runTask`).
>
> **Use other primitives when**
> - `fp-ts` exports the primitive directly, such as `ReadonlyArray.isNonEmpty`, `ReadonlyArray.filterMap`, or `boolean.match`.

| Group | Exports | Purpose |
| :--- | :--- | :--- |
| Typed errors | `LoomError<T>`, `constError` | Makes a frozen `{ type, message }` error object one time and uses it again on each call. |
| IO and Task boundary | `Cleanup`, `Effect`, `noopIO`, `runIO`, `runTask`, `whenIO`, `whenLazyIO`, `optionToIO` | Runs lazy `IO` and `Task` thunks at the DOM boundary and guards conditional or `Option` effects. |
| Endomorphism folds | `foldEndomorphisms`, `whenEndomorphism`, `whenFlagEndomorphism`, `fromOptionEndomorphism` | Composes `Endomorphism<S>` state updates in sequence with state predicates, boolean flags, and `Option` values. |
| Predicates | `atLeast`, `below`, `numberEq`, `minStringLength`, `stringEq`, `isNonEmptyString` | Supplies reusable numeric and string `Predicate` combinators. |
| Ordered matchers | `Case<A, B>`, `Matcher<A, B>`, `matchCase`, `matchRefinement`, `matchConst`, `matchDefault`, `match` | Evaluates `Option` arms in sequence, narrows union types with `Refinement`, and stops at the first `Some`. |
| String monoids and format | `separatorMonoid`, `joinMiddleDot`, `formatScreamingSnakeCase` | Joins non-empty segments with `" · "` and formats uppercase GraphQL enums such as `PLASMID_NAME` as `"Plasmid name"`. |

**Call:**

```ts
import {
  foldEndomorphisms,
  formatScreamingSnakeCase,
  joinMiddleDot,
  whenFlagEndomorphism,
} from "../shared/fp"

const subtitle = joinMiddleDot([
  "DBS0236922",
  "",
  formatScreamingSnakeCase("PLASMID_NAME"),
]) // "DBS0236922 · Plasmid name"

const step = foldEndomorphisms<number>([
  (count) => count + 1,
  whenFlagEndomorphism<number>(true)((count) => count * 2),
])
```

#### Building blocks

- `foldEndomorphisms` folds a list of `Endomorphism<S>` functions with `Monoid.concatAll(Endomorphism.getMonoid<S>())`.
- `minStringLength` composes `atLeast(length)` with `Predicate.contramap(string.size)`.
- `isNonEmptyString` negates `string.isEmpty` with `Predicate.not`.
- `match(fallback, cases)` runs `ReadonlyArray.findFirstMap` and then `Option.getOrElse`.
- `matchRefinement` narrows a union input through `Option.fromPredicate(refinement)` before it maps the result.
- `separatorMonoid` filters segments with `isNonEmptyString` and joins them with `ReadonlyArray.intercalate(string.Monoid)(separator)`.

### Shared JSON decoders

`src/shared/decode.ts` supplies pure JSON field readers for untrusted GraphQL payloads. The two widgets compose these readers in flat `Option.Do` pipelines and not unsafe type casts.

| Category | Exports | Behavior |
| :--- | :--- | :--- |
| Types and guards | `UnknownRecord`, `StockEntityKind`, `isPlainRecord`, `isStockEntityKind` | Narrows plain non-null, non-array objects and `"STRAIN" \| "PLASMID"` entity strings. |
| Structural readers | `readRecord`, `readProperty`, `readPath` | Reads a record, a non-null property, or a nested key path into `Option`. |
| Strict field readers | `readString`, `readNumber`, `readBoolean`, `readArray`, `readStockEntityKind` | Gets a typed field into `Option` and rejects `NaN`, `Infinity`, or incorrect types. |
| Defaulted readers | `readStringOr`, `readNumberOr`, `readBooleanOr` | Gets a typed field or gives the supplied fallback value. |

#### Building blocks

- `readPath` folds `keys` with `ReadonlyArray.reduce`, `Option.flatMap(readRecord)`, and `Option.flatMap(readProperty(key))`.
- `readNumber` makes sure that `typeof value === "number" && Number.isFinite(value)` before it emits `Some`.
- `readStringOr`, `readNumberOr`, and `readBooleanOr` compose each strict reader with `Option.getOrElse(constant(fallback))`.

### URL resolvers

`src/shared/url.ts` resolves strain detail, plasmid detail, entity detail, and full catalog URLs with `fp-ts/boolean` `match` and no imperative branches.

- **Signature:** `resolveStockCenterHref: (stockcenterUrl: string, path: string) => string`
- **Signature:** `applyUrlTemplate: (template: string, params: UrlTemplateParams) => string`
- **Signature:** `resolveStrainHref: (config: DcrUrlConfig, id: string) => string`
- **Signature:** `resolvePlasmidHref: (config: DcrUrlConfig, id: string) => string`
- **Signature:** `resolveEntityHref: (config: DcrUrlConfig, entity: StockEntityKind, id: string) => string`
- **Signature:** `resolveCatalogHref: (config: DcrUrlConfig, query: string) => string`

#### Building blocks

- `resolveStockCenterHref` removes end slashes from `stockcenterUrl` and start slashes from `path`.
- `applyUrlTemplate` trims the template string and replaces `{id}` and `{query}` with `encodeURIComponent` values.
- `hasTemplate` composes `string.trim` with `isNonEmptyString`. Each resolver uses `boolean.match` to select Option A (`resolveStockCenterHref`) when empty or Option C (`applyUrlTemplate`) when present.
- `resolveEntityHref` selects `resolveStrainHref` or `resolvePlasmidHref` from the compile-time exhaustive `ENTITY_HREF_RESOLVERS: Readonly<Record<StockEntityKind, (config: DcrUrlConfig, id: string) => string>>` table.

### Optics and state endomorphisms

The two widgets isolate immutable state transitions behind `monocle-ts` lenses and composable `Endomorphism` functions.

#### Search Box optics and state

`src/widgets/search-box/optics.ts` derives lenses from `Lens.id<SearchBoxState>()`, and `src/widgets/search-box/state.ts` composes state updates and keyboard routing.

- **Lenses (`search-box/optics.ts`):** `inputValueLens`, `searchTermLens`, `isOpenLens`, `activeIndexLens`, `statusLens`, `suggestionsLens`, and `errorMessageLens`.
- **State transitions (`search-box/state.ts`):** `applyInputChange(minChars, nextValue)`, `applyClearInput`, `applyFocusInput(minChars)` (guarded with `whenEndomorphism`), `applyCloseDropdown`, `applyDebounceStart(searchTerm)`, `applySuggestionsLoaded(suggestions)`, `applySuggestionsError(message)`, and `isDropdownVisible(state, minChars)`.
- **Keyboard and IME reducer (`stepKeyDown`):**

  **Signature:** `stepKeyDown: (input: KeyStepInput) => KeyStepOutcome`

  `stepKeyDown` composes named `Predicate<KeyStepInput>` combinators (`hasKey`, `isDropdownOpen`, `hasNavItems`, `isComposingKey`, `hasActiveOption`, `hasSubmittableQuery`) with `Predicate.and` and `Predicate.not`. It passes those predicates to `match<KeyStepInput, KeyStepOutcome>` with ordered `matchCase` arms and `matchDefault`:
  1. `isImeEnter`: `Enter` while `isComposing` or `keyCode === 229` sets `preventDefault: true` and emits no action (IME guard).
  2. `isEscape`: `Escape` closes the dropdown with `applyCloseDropdown`.
  3. `isArrowDownClosed`: closed dropdown, `ArrowDown`, and non-empty `navItems` open the dropdown at index `0`.
  4. `isArrowDownOpen`: open dropdown, `ArrowDown`, and non-empty `navItems` increase `activeIndex` to a maximum of `navItems.length - 1`.
  5. `isArrowUpOpen`: open dropdown, `ArrowUp`, and non-empty `navItems` decrease `activeIndex` to a minimum of `-1`.
  6. `isEnterOnActiveOption`: open dropdown, `Enter`, and `activeIndex >= 0` find the item with `ReadonlyArray.lookup`, close the dropdown, and emit `{ kind: "select", item }`.
  7. `isEnterSubmit`: `Enter` with a trimmed query that meets `minChars` closes the dropdown and emits `{ kind: "submit", query }`.

#### Catalog List optics and state

`src/widgets/catalog-list/optics.ts` derives lenses from `Lens.id<CatalogListState>()`, and `src/widgets/catalog-list/state.ts` composes filter, pagination, and URL hydration updates.

- **Lenses (`catalog-list/optics.ts`):** `searchInputValueLens`, `queryLens`, `entityLens`, `groupLens`, `onlyInStockLens`, `viewLens`, `statusLens`, `entriesLens`, `totalCountLens`, `cursorsLens`, and `errorMessageLens`.
- **Normalizers and exhaustive tables (`catalog-list/state.ts`):** `normalizeEntityFilter`, `normalizeViewMode`, `normalizeGroupForEntity`, and `getGroupOptionsForEntity` use compile-time exhaustive `Readonly<Record<CatalogEntityFilter, ...>>` tables (`GROUP_VALUES_BY_ENTITY` and `GROUP_OPTIONS_BY_ENTITY`).
- **State transitions (`catalog-list/state.ts`):** `applySearchInput`, `applyCommitQuery`, `applyExternalQuery`, `applyClearSearchInput`, `applyEntityChange`, `applyGroupChange`, `applyOnlyInStockChange`, `applyViewModeChange`, `applyLoadStart`, `applyLoadMoreStart`, `applyPageLoaded`, `applyMoreLoaded`, `applyLoadError`, `isSearchMode`, and `hasMorePages`.
- **Composed `Endomorphism` folds:** `hydrateStateFromUrlParams` folds `entity`, `group`, `in_stock`, and `q` query parameters with `foldEndomorphisms` and `fromOptionEndomorphism`. `DcrCatalogListElement.willUpdate` (`applyChangedProperties`) and `initializeStateFromPropsAndUrl` fold conditional property updates with `foldEndomorphisms` and `whenFlagEndomorphism`.

### GraphQL TaskEither pipeline

The two widgets use the same native `fetch` transport for GraphQL in `src/shared/graphql.ts` to keep bundle sizes small without Apollo Client.

#### Shared transport and error union (`src/shared/graphql.ts`)

- **Signature:** `postGraphql: (params: PostGraphqlParams) => TaskEither<GraphqlError, UnknownRecord>`
- **Signature:** `decodeGraphqlDataRoot: (raw: unknown) => Either<GraphqlError, UnknownRecord>`
- **Signature:** `decodeGraphqlErrorMessage: (record: UnknownRecord) => Option<string>`
- **Signature:** `formatGraphqlError: (networkFallback: string) => (error: GraphqlError) => string`

| `GraphqlError` variant | Shape | Failure condition |
| :--- | :--- | :--- |
| `NetworkError` | `{ type: "NetworkError"; aborted: boolean; cause: unknown }` | Native `fetch` rejects or aborts (`DOMException` with `name === "AbortError"`). |
| `HttpError` | `{ type: "HttpError"; status: number }` | HTTP response has `response.ok === false`. |
| `JsonError` | `{ type: "JsonError"; cause: unknown }` | `response.json()` rejects on invalid JSON. |
| `GraphqlResponseError` | `{ type: "GraphqlError"; message: string }` | Response payload includes `errors[0].message`. |
| `DecodeError` | `{ type: "DecodeError"; message: string }` | Response payload has no `data` object or does not have expected widget fields. |

- `postGraphql` chains `TaskEither.tryCatch` (`fetch` with `AbortSignal`), `requireOkResponse` (`HttpError`), `readResponseJson` (`JsonError`), and `decodeGraphqlDataRoot` (`GraphqlResponseError` or `DecodeError`).
- `NetworkError` and `JsonError` keep the original `cause: unknown` value for diagnostics.
- `formatGraphqlError` changes each `GraphqlError` variant into a user message with `match` and `matchRefinement` (`isNetworkError`, `isHttpError`, `isJsonError`, `isGraphqlResponseError`, `isDecodeError`).

#### Widget GraphQL clients and `Option.Do` decoders

- **Search Box (`src/widgets/search-box/graphql.ts`):** Exports `fetchStockSuggestions`, `decodeSuggestionsPayload`, `formatFieldLabel` (alias of `formatScreamingSnakeCase`), and `buildNavItems`.
  - `decodeSuggestionItem` validates each record in a flat `Option.Do` pipeline (`bindTo`, `bind`, `let`, `map`) over `src/shared/decode.ts` readers.
  - `decodeSuggestionsFromData` reads `["listStockSuggestions", "suggestions"]` with `readPath` and filters valid `STRAIN` and `PLASMID` items with `ReadonlyArray.filterMap`.
  - `buildNavItems` divides `STRAIN` and `PLASMID` items with `takeLeft(DISPLAY_LIMIT)` (`DISPLAY_LIMIT = 4`). It sets `showTopDivider: true` on the first plasmid when strains are available, and adds `CatalogFooterNavItem` when entity items are available.
- **Catalog List (`src/widgets/catalog-list/graphql.ts`):** Exports `fetchCatalogPage`, `decodeSearchStocksPayload`, `decodeBrowseListPayload`, and `formatCatalogFieldLabel` (alias of `formatScreamingSnakeCase`).
  - `decodeSearchEntry`, `decodeBrowseEntry`, and `decodeBrowseListPayload` use flat `Option.Do` pipelines (`bindTo`, `bind`, `let`, `map`) over `src/shared/decode.ts` readers.
  - `fetchCatalogPage` runs `SearchStocks` when `isSearchMode` is true, or runs `StrainList` and `PlasmidListFilter` in browse mode.
  - `fetchAllStreams` runs strain and plasmid queries in parallel with `TaskEither.Do` and `TaskEither.apS`.
  - Compile-time exhaustive `Readonly<Record<...>>` tables (`STRAIN_TYPE_BY_GROUP`, `PLASMID_TYPE_BY_GROUP`, `SEARCH_VARIABLES_BY_ENTITY`, `BROWSE_PAGE_FETCHERS`) map filter state to query variables and fetchers.

### Pure Lit view and effect boundary

Shared Lit helpers and Lit `ReactiveController` classes keep view templates pure and element classes thin.

#### Shared Lit helpers (`src/shared/lit.ts`)

| Group | Exports | Purpose |
| :--- | :--- | :--- |
| Element and navigation | `defaultNavigateHandler`, `registerElement`, `handleAnchorNavigationIO` | Registers custom elements one time and resolves native or custom anchor navigation. |
| Template and ARIA | `whenTemplate`, `fromOptionTemplate`, `classWhen`, `toAriaBool`, `toRelAttr` | Renders conditional or `Option` Lit templates, CSS class toggles, ARIA booleans, and `rel="noopener noreferrer"`. |
| Event dispatch | `dispatchCancelableEvent`, `dispatchComposedEvent` | Dispatches composed `CustomEvent` instances across the Shadow Root boundary as lazy `IO` thunks. |

- `handleAnchorNavigationIO` examines `allowed` after a cancelable click event. If a host listener cancels the event, it calls `event.preventDefault()`. If a custom `navigateHandler` replaces `defaultNavigateHandler`, it prevents native navigation and calls `navigateHandler(href, target)`. If not, it lets the native `<a href target>` link run.

#### Reactive controllers (`src/shared/controllers/`)

- **`AbortableTaskController` (`src/shared/controllers/abortable-task.ts`):** Holds `#debounceTimer: Option<TimerHandle>` and `#abortController: Option<AbortController>` for a Lit host. Its methods `clearTimer`, `abortInflight`, `cancel`, `schedule(delayMs, onFire, cancelInflight)`, and `run({ buildTask, onError, onSuccess })` control debounced and in-flight `TaskEither` queries. It guards completion callbacks with `whenLazyIO(() => !controller.signal.aborted)` and calls `this.cancel()` in `hostDisconnected()`.
- **`ExternalListenerController` (`src/shared/controllers/external-listeners.ts`):** Holds `#cleanup: Option<Cleanup>` for one `Effect` (`IO<Cleanup>`) that you can replace. Its methods `attach(register)`, `sync(enabled, register)`, and `detach()` control `document` `pointerdown`, `window` `popstate`, and linked `search-box` element listeners. It calls `this.detach()` automatically in `hostDisconnected()`.

#### Pure views, styles, and thin element shells

- **Pure views (`src/widgets/search-box/view.ts` and `src/widgets/catalog-list/view.ts`):** `renderSearchBoxView` and `renderCatalogListView` map read-only view-model records to Lit `TemplateResult` values. The two views dispatch statuses, view modes, sizes, and entity badges through compile-time exhaustive `Readonly<Record<...>>` tables (`SIZE_TOKENS`, `ENTITY_BADGE_RENDERERS`, `DROPDOWN_STATUS_RENDERERS`, `VIEW_MODE_RENDERERS`, `BODY_STATUS_RENDERERS`). `search-box/view.ts` dispatches `NavItem` rows with `match` and `matchRefinement` (`isEntityNavItem`, `isCatalogFooterNavItem`).
- **Safe biological markup (`src/shared/format-bio.ts`):** `renderBioMarkup` decodes scientific HTML entities. It parses permitted `<i>`, `<b>`, `<sup>`, and `<sub>` tags into safe Lit templates without raw HTML injection.
- **Tailwind CSS v4 styles for the Shadow DOM (`src/shared/theme.css`, `src/widgets/*/styles.css`):** Each widget stylesheet imports Tailwind CSS v4 `theme.css` and `utilities.css`. It bridges `--dcr-*` tokens (with `--dcr-available-*` and `--dcr-unavailable-*` in `catalog-list`) through `@theme inline`, and attaches through `?inline` and `unsafeCSS`.
- **Thin element shells (`DcrSearchBoxElement` and `DcrCatalogListElement`):** The two elements pass debounce timers and abort signals to `AbortableTaskController`, and pass external listeners to `ExternalListenerController`. They run DOM events and navigation through `src/shared/lit.ts` and `runIO`. `DcrSearchBoxElement` dispatches `NavigateAction` outcomes with `match` and `matchRefinement` (`isSelectAction`, `isSubmitAction`). `DcrCatalogListElement` connects zero-JS `search-box` events, updates `sync-url` query parameters, and folds `willUpdate` changes with `foldEndomorphisms`.

### Shadow DOM style and event boundary

`DcrSearchBoxElement` and `DcrCatalogListElement` render inside an open Shadow Root (`mode: "open", delegatesFocus: true`). This boundary isolates host global CSS (`input`, `button`, `a`) from the internal Tailwind CSS v4 stylesheet of each widget. It keeps explicit style and event contracts active:

![Shadow DOM style and event boundary](diagrams/shadow-dom-boundary.svg)

- **Blocked host CSS:** Global element selectors on the host document cannot go into the Shadow Root. Tailwind utilities compiled into `stylesText` stay scoped inside the widget.
- **Explicit style contracts:** Host stylesheets set style properties through inherited `--dcr-*` CSS custom properties and `part="..."` attributes (12 parts in `search-box/view.ts` and 27 parts in `catalog-list/view.ts`).
- **Composed DOM events:** `dispatchCancelableEvent` makes `dcr-select`, `dcr-submit`, and `dcr-item-select` with `bubbles: true, composed: true, cancelable: true`. `dispatchComposedEvent` makes `dcr-filter-change` with `bubbles: true, composed: true`. Host listeners receive these events above the Shadow Root and can stop `navigateHandler` with `event.preventDefault()`.

## Build outputs

Three Vite library configs emit standalone ES module bundles into `dist/`:

| Config | Entrypoint | Output | `emptyOutDir` | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `vite.config.ts` | `src/index.ts` | `dist/dcr-widgets.min.js` | `true` | Full widget suite bundle |
| `vite.search-box.config.ts` | `src/widgets/search-box/index.ts` | `dist/dcr-search-box.min.js` | `false` | Standalone `<dcr-search-box>` bundle |
| `vite.catalog-list.config.ts` | `src/widgets/catalog-list/index.ts` | `dist/dcr-catalog-list.min.js` | `false` | Standalone `<dcr-catalog-list>` bundle |

The two servers (dev and preview) set `cors: true` in `vite.config.ts` for cross-origin embed tests.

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
│   │   │   ├── controllers.test.ts                   # Unit tests for AbortableTaskController and ExternalListenerController
│   │   │   ├── formatBio.test.ts                     # Unit tests for biological entity and markup formatting
│   │   │   └── shared.test.ts                        # Unit tests for fp, decode, graphql, and url shared modules
│   │   ├── controllers/
│   │   │   ├── abortable-task.ts                     # AbortableTaskController Lit ReactiveController for debounce and AbortController
│   │   │   └── external-listeners.ts                 # ExternalListenerController Lit ReactiveController for external DOM listeners
│   │   ├── decode.ts                                 # Pure Option-based JSON field readers, StockEntityKind, and UnknownRecord
│   │   ├── format-bio.ts                             # XSS-safe <i>, <b>, <sup>, <sub> and entity Lit formatter
│   │   ├── fp.ts                                     # IO/Task runners, Endomorphism folds, predicates, matchRefinement, and string monoids
│   │   ├── graphql.ts                                # Shared lazy TaskEither POST transport, GraphqlError union, and formatGraphqlError
│   │   ├── lit.ts                                    # Shared Lit template, ARIA, CustomEvent, navigation, and registration helpers
│   │   ├── theme.css                                 # Shadow DOM :host reset and --dcr-* tokens for dicty, nord, and dark themes
│   │   └── url.ts                                    # Option A base URL, Option C {id}/{query} templates, and resolveEntityHref
│   ├── widgets/
│   │   ├── catalog-list/
│   │   │   ├── __tests__/
│   │   │   │   ├── catalogListPure.test.ts           # Pure unit tests for catalog state, URL hydration, and GraphQL decoders
│   │   │   │   └── dcrCatalogList.test.ts            # Vitest + Testing Library browse/search, filter, view, and search-box tests
│   │   │   ├── dcr-catalog-list.ts                   # Thin DcrCatalogListElement shell, shared controllers, search-box link, and sync-url
│   │   │   ├── graphql.ts                            # SearchStocks, StrainList, and PlasmidListFilter clients with Option.Do decoders
│   │   │   ├── index.ts                              # Standalone <dcr-catalog-list> entrypoint and exports
│   │   │   ├── optics.ts                             # monocle-ts lenses for CatalogListState
│   │   │   ├── state.ts                              # Pure CatalogListState Endomorphism transitions, normalizers, and URL hydration
│   │   │   ├── styles.css                            # Tailwind CSS v4 @theme inline bridge and card/table rules
│   │   │   ├── types.ts                              # Public/internal catalog types and default constants
│   │   │   └── view.ts                               # Pure CatalogViewModel -> Lit renderer with exhaustive lookup tables
│   │   └── search-box/
│   │       ├── __tests__/
│   │       │   ├── dcrSearchBox.test.ts              # Vitest + Testing Library Shadow DOM, URL, keyboard/IME, and error fallback tests
│   │       │   └── searchBoxPure.test.ts             # Pure unit tests for search-box decoders, nav items, state, and stepKeyDown
│   │       ├── dcr-search-box.ts                     # Thin DcrSearchBoxElement shell, shared controllers, and registerDcrSearchBox
│   │       ├── graphql.ts                            # ListStockSuggestions TaskEither client, Option.Do decoders, and buildNavItems
│   │       ├── index.ts                              # Standalone <dcr-search-box> entrypoint and public type/constant exports
│   │       ├── optics.ts                             # monocle-ts lenses for SearchBoxState
│   │       ├── state.ts                              # Pure SearchBoxState updaters and stepKeyDown keyboard/IME Predicate reducer
│   │       ├── styles.css                            # Tailwind CSS v4 @theme inline bridge and Shadow DOM surface rules
│   │       ├── types.ts                              # Public/internal types, exhaustive union folds, tag name, and default constants
│   │       └── view.ts                               # Pure ViewModel -> Lit renderer with exhaustive tables, foldNavItem, and ARIA combobox
│   ├── index.ts                                      # Full widget bundle barrel entrypoint
│   └── vite-env.d.ts                                 # TypeScript ambient module declaration for *.css?inline
├── index.html                                        # Local Vite playground (search-box & catalog-list demos)
├── package.json                                      # Scripts and dependencies (Lit 3, Tailwind v4, fp-ts, monocle-ts)
├── README.md                                         # Suite overview & entry portal
├── setup.ts                                          # Vitest @testing-library/jest-dom setup
├── tsconfig.json                                     # Strict bundler TypeScript configuration
├── vite.catalog-list.config.ts                       # Vite ES library build -> dist/dcr-catalog-list.min.js
├── vite.config.ts                                    # Vite ES library build -> dist/dcr-widgets.min.js
├── vite.search-box.config.ts                         # Vite ES library build -> dist/dcr-search-box.min.js
└── vitest.config.ts                                  # Vitest + jsdom test runner configuration
```

## Development

Run all workspace tasks with Yarn (`corepack yarn`):

```bash
# Install dependencies
corepack yarn install

# Start the local playground at http://localhost:5174
corepack yarn dev

# Build all three ES module bundles (dist/dcr-widgets.min.js, dist/dcr-search-box.min.js, and dist/dcr-catalog-list.min.js)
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
