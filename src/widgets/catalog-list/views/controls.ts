import { match as Bmatch } from "fp-ts/boolean"
import { flow, pipe } from "fp-ts/function"
import {
  bindTo as IdbindTo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import {
  apS as RAapS,
  bindTo as RAbindTo,
  isNonEmpty as RAisNonEmpty,
  map as RAmap,
  of as RAof,
} from "fp-ts/ReadonlyArray"
import { trim as Strim } from "fp-ts/string"
import { html, type TemplateResult } from "lit"

import { isNonEmptyString } from "../../../shared/fp"
import {
  classWhen,
  foldViews,
  guardView,
  toAriaBool,
  whenTemplate,
  wrapView,
  type TemplateNode,
  type TemplateView,
} from "../../../shared/lit"
import { getGroupOptionsForEntity, isSearchMode } from "../state"
import type {
  CatalogEntityFilter,
  CatalogGroupFilter,
  CatalogGroupOption,
  CatalogViewMode,
} from "../types"
import { renderClearIcon, renderSearchIcon } from "./icons"
import type {
  CatalogViewCallbacks,
  CatalogViewModel,
  EntityTabOption,
} from "./types"

type ViewModeOption = Readonly<{
  mode: CatalogViewMode
  label: string
  borderClass: string
}>

type ViewModeButtonContext = Readonly<{
  option: ViewModeOption
  activeView: CatalogViewMode
  callbacks: CatalogViewCallbacks
}>

const VIEW_MODE_OPTIONS: ReadonlyArray<ViewModeOption> = [
  { mode: "list", label: "List", borderClass: "" },
  { mode: "table", label: "Table", borderClass: "border-l border-dcr-border" },
]

const ENTITY_TAB_OPTIONS: ReadonlyArray<EntityTabOption> = [
  { value: "all", label: "All Results" },
  { value: "strain", label: "Strains" },
  { value: "plasmid", label: "Plasmids" },
]

const getViewButtonClass = (isActive: boolean): string =>
  classWhen(
    isActive,
    "bg-dcr-active-bg text-dcr-accent",
    "bg-transparent text-dcr-muted hover:bg-dcr-hover-bg hover:text-dcr-ink",
  )

const renderViewModeButton = ({
  option,
  activeView,
  callbacks,
}: ViewModeButtonContext): TemplateResult => {
  const isActive = activeView === option.mode
  return html`
    <button
      type="button"
      part="view-button"
      aria-pressed=${toAriaBool(isActive)}
      @click=${callbacks.onViewModeChange(option.mode)}
      class="cursor-pointer ${option.borderClass} px-3 py-1.5 text-xs font-semibold transition-colors ${getViewButtonClass(isActive)}">
      ${option.label}
    </button>
  `
}

const renderViewSwitcherGroup: TemplateView<CatalogViewModel> = (
  model,
) => html`
  <div
    part="view-switcher"
    role="group"
    aria-label="catalog view mode"
    class="inline-flex overflow-hidden rounded-dcr-btn border border-dcr-border bg-dcr-surface">
    ${pipe(
      VIEW_MODE_OPTIONS,
      RAbindTo("option"),
      RAapS("activeView", RAof(model.state.view)),
      RAapS("callbacks", RAof(model.callbacks)),
      RAmap(renderViewModeButton),
    )}
  </div>
`

const renderViewSwitcher: TemplateView<CatalogViewModel> = pipe(
  renderViewSwitcherGroup,
  guardView(({ showViewSwitcher }: CatalogViewModel) => showViewSwitcher),
)

type HeaderSeed = Readonly<{ model: CatalogViewModel }>
type HeaderWithHeading = HeaderSeed & Readonly<{ cleanHeading: string }>
type HeaderReady = HeaderWithHeading & Readonly<{ hasHeading: boolean }>

const renderHeadingTitle: TemplateView<HeaderReady> = pipe(
  ({ cleanHeading }: HeaderReady) => html`
    <h2
      part="heading"
      class="text-2xl font-bold tracking-[-0.02em] text-dcr-ink">
      ${cleanHeading}
    </h2>
  `,
  guardView(({ hasHeading }: HeaderReady) => hasHeading),
)

const renderHeaderViewSwitcher: TemplateView<HeaderReady> = ({ model }) =>
  renderViewSwitcher(model)

const asHeaderRow = (body: TemplateNode): TemplateResult => html`
  <div
    part="header"
    class="mb-4 flex flex-wrap items-center justify-between gap-3">
    ${body}
  </div>
`

const renderHeaderRow: TemplateView<HeaderReady> = pipe(
  [renderHeadingTitle, renderHeaderViewSwitcher],
  foldViews,
  wrapView(asHeaderRow),
  guardView(
    ({ hasHeading, model }: HeaderReady) =>
      hasHeading || model.showViewSwitcher,
  ),
)

const renderHeader: TemplateView<CatalogViewModel> = flow(
  IdbindTo("model"),
  Idlet("cleanHeading", ({ model }: HeaderSeed) => Strim(model.heading)),
  Idlet("hasHeading", ({ cleanHeading }: HeaderWithHeading) =>
    isNonEmptyString(cleanHeading),
  ),
  Idmap(renderHeaderRow),
)

const renderSearchFieldIcon: TemplateView<CatalogViewModel> = () =>
  renderSearchIcon()

const renderSearchTextField: TemplateView<CatalogViewModel> = (model) => html`
  <input
    part="search-input"
    type="search"
    autocomplete="off"
    spellcheck="false"
    aria-label="Filter catalog stocks"
    .value=${model.state.searchInputValue}
    placeholder=${model.placeholder}
    @input=${model.callbacks.onSearchInput}
    class="min-w-0 flex-1 border-0 bg-transparent text-sm text-dcr-ink outline-none placeholder:text-dcr-muted" />
`

const renderSearchClearButton: TemplateView<CatalogViewModel> = pipe(
  (model: CatalogViewModel) => html`
    <button
      type="button"
      part="search-clear"
      aria-label="clear catalog filter"
      @click=${model.callbacks.onSearchClear}
      class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-dcr-muted transition-colors hover:bg-dcr-hover-bg hover:text-dcr-ink">
      ${renderClearIcon()}
    </button>
  `,
  guardView((model: CatalogViewModel) =>
    isNonEmptyString(model.state.searchInputValue),
  ),
)

const asSearchBar = (body: TemplateNode): TemplateResult => html`
  <div
    part="search-bar"
    class="dcr-search-surface mb-4 flex items-center gap-2.5 rounded-dcr-bar border border-dcr-border bg-dcr-surface px-3.5 py-2.5 transition-all">
    ${body}
  </div>
`

const renderSearchInput: TemplateView<CatalogViewModel> = pipe(
  [renderSearchFieldIcon, renderSearchTextField, renderSearchClearButton],
  foldViews,
  wrapView(asSearchBar),
  guardView(({ showSearch }: CatalogViewModel) => showSearch),
)

const getEntityPillClass = (selected: boolean): string =>
  classWhen(
    selected,
    "border-dcr-accent bg-dcr-active-bg text-dcr-accent",
    "border-dcr-border bg-dcr-surface text-dcr-ink hover:bg-dcr-hover-bg",
  )

const getGroupPillClass = (selected: boolean): string =>
  classWhen(
    selected,
    "border-dcr-accent bg-dcr-accent text-dcr-accent-fg",
    "border-dcr-border bg-dcr-surface text-dcr-muted hover:bg-dcr-hover-bg hover:text-dcr-ink",
  )

type EntityPillContext = Readonly<{
  option: EntityTabOption
  activeEntity: CatalogEntityFilter
  callbacks: CatalogViewCallbacks
}>

type GroupPillContext = Readonly<{
  option: CatalogGroupOption
  activeGroup: CatalogGroupFilter
  callbacks: CatalogViewCallbacks
}>

const renderEntityPill = ({
  option,
  activeEntity,
  callbacks,
}: EntityPillContext): TemplateResult => {
  const selected = activeEntity === option.value
  return html`
    <button
      type="button"
      part="filter-pill"
      aria-pressed=${toAriaBool(selected)}
      @click=${callbacks.onEntityChange(option.value)}
      class="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${getEntityPillClass(selected)}">
      ${option.label}
    </button>
  `
}

const renderGroupPill = ({
  option,
  activeGroup,
  callbacks,
}: GroupPillContext): TemplateResult => {
  const selected = activeGroup === option.value
  return html`
    <button
      type="button"
      part="filter-pill"
      aria-pressed=${toAriaBool(selected)}
      @click=${callbacks.onGroupChange(option.value)}
      class="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${getGroupPillClass(selected)}">
      ${option.label}
    </button>
  `
}

const renderEntityFilterGroup: TemplateView<CatalogViewModel> = (
  model,
) => html`
  <div
    role="group"
    aria-label="stock entity filter"
    class="flex flex-wrap items-center gap-2">
    ${pipe(
      ENTITY_TAB_OPTIONS,
      RAbindTo("option"),
      RAapS("activeEntity", RAof(model.state.entity)),
      RAapS("callbacks", RAof(model.callbacks)),
      RAmap(renderEntityPill),
    )}
  </div>
`

const renderFilterDivider: TemplateView<CatalogViewModel> = () => html`
  <span aria-hidden="true" class="mx-1 h-5 w-px bg-dcr-border"></span>
`

const renderStockToggle: TemplateView<CatalogViewModel> = (model) => html`
  <button
    type="button"
    part="stock-toggle"
    aria-pressed=${toAriaBool(model.state.onlyInStock)}
    @click=${model.callbacks.onOnlyInStockToggle}
    class="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${getEntityPillClass(model.state.onlyInStock)}">
    Available items only
  </button>
`

const asPrimaryFilterRow = (body: TemplateNode): TemplateResult => html`
  <div class="flex flex-wrap items-center gap-2">${body}</div>
`

const renderPrimaryFilterRow = pipe(
  [renderEntityFilterGroup, renderFilterDivider, renderStockToggle],
  foldViews,
  wrapView(asPrimaryFilterRow),
)

const renderGroupFilterRow: TemplateView<CatalogViewModel> = (model) => {
  const groupOptions = getGroupOptionsForEntity(model.state.entity)
  return whenTemplate(
    RAisNonEmpty(groupOptions),
    () => html`
      <div
        role="group"
        aria-label="stock group filter"
        class="flex flex-wrap items-center gap-2">
        ${pipe(
          groupOptions,
          RAbindTo("option"),
          RAapS("activeGroup", RAof(model.state.group)),
          RAapS("callbacks", RAof(model.callbacks)),
          RAmap(renderGroupPill),
        )}
      </div>
    `,
  )
}

const asFilterRibbon = (body: TemplateNode): TemplateResult => html`
  <div part="filters" class="mb-4 flex flex-col gap-2.5">${body}</div>
`

const renderFilterRibbon: TemplateView<CatalogViewModel> = pipe(
  [renderPrimaryFilterRow, renderGroupFilterRow],
  foldViews,
  wrapView(asFilterRibbon),
  guardView(({ showFilters }: CatalogViewModel) => showFilters),
)

const renderSummaryTextLine: TemplateView<CatalogViewModel> = ({
  state,
  minChars,
}) => {
  const label = pipe(
    isSearchMode(state.query, minChars),
    Bmatch(
      () =>
        `Showing ${state.entries.length} of ${state.totalCount.toLocaleString()} stocks`,
      () =>
        `Found ${state.entries.length} matching stocks for “${Strim(state.query)}”`,
    ),
  )
  return html`
    <p part="summary-bar" class="mb-3 text-xs font-medium text-dcr-muted">
      ${label}
    </p>
  `
}

const renderSummaryBar: TemplateView<CatalogViewModel> = pipe(
  renderSummaryTextLine,
  guardView(
    ({ state }: CatalogViewModel) =>
      state.status === "ready" || state.status === "loadingMore",
  ),
)

export {
  renderFilterRibbon,
  renderHeader,
  renderSearchInput,
  renderSummaryBar,
}
