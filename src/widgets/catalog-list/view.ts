import { match as Bmatch } from "fp-ts/boolean"
import { constant, pipe, type LazyArg } from "fp-ts/function"
import { getOrElse as OgetOrElse, match as Omatch } from "fp-ts/Option"
import {
  isNonEmpty as RAisNonEmpty,
  map as RAmap,
} from "fp-ts/ReadonlyArray"
import { trim as Strim } from "fp-ts/string"
import { html, nothing, type TemplateResult } from "lit"

import { renderBioMarkup, truncateText } from "../../shared/format-bio"
import { isNonEmptyString } from "../../shared/fp"
import {
  classWhen,
  fromOptionTemplate,
  toAriaBool,
  toRelAttr,
  whenTemplate,
} from "../../shared/lit"
import {
  getGroupOptionsForEntity,
  hasMorePages,
  isSearchMode,
} from "./state"
import {
  SUMMARY_MAX_CHARS,
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
  type CatalogGroupOption,
  type CatalogListState,
  type CatalogStatus,
  type CatalogViewMode,
  type DcrTarget,
  type SearchMatchInfo,
  type StockEntityKind,
} from "./types"

type CatalogViewCallbacks = Readonly<{
  onSearchInput: (event: Event) => void
  onSearchClear: () => void
  onEntityChange: (entity: CatalogEntityFilter) => () => void
  onGroupChange: (group: CatalogGroupFilter) => () => void
  onOnlyInStockToggle: () => void
  onViewModeChange: (view: CatalogViewMode) => () => void
  onItemClick: (entry: CatalogEntry) => (event: MouseEvent) => void
  onLoadMore: () => void
  onRetry: () => void
}>

type CatalogViewModel = Readonly<{
  state: CatalogListState
  heading: string
  placeholder: string
  minChars: number
  target: DcrTarget
  showSearch: boolean
  showFilters: boolean
  showViewSwitcher: boolean
  callbacks: CatalogViewCallbacks
}>

type EntityTabOption = Readonly<{
  value: CatalogEntityFilter
  label: string
}>

const ENTITY_TAB_OPTIONS: ReadonlyArray<EntityTabOption> = [
  { value: "all", label: "All Results" },
  { value: "strain", label: "Strains" },
  { value: "plasmid", label: "Plasmids" },
]

const renderSearchIcon = (): TemplateResult => html`
  <svg
    class="h-4 w-4 text-dcr-muted"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true">
    <circle cx="11" cy="11" r="7"></circle>
    <path d="m20 20-3.5-3.5"></path>
  </svg>
`

const renderClearIcon = (): TemplateResult => html`
  <svg
    class="h-4 w-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true">
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </svg>
`

const ENTITY_BADGE_RENDERERS: Readonly<
  Record<StockEntityKind, LazyArg<TemplateResult>>
> = {
  STRAIN: () => html`
    <span
      part="badge-strain"
      class="inline-flex shrink-0 items-center rounded border border-dcr-strain-border bg-dcr-strain-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-strain-fg uppercase">
      strain
    </span>
  `,
  PLASMID: () => html`
    <span
      part="badge-plasmid"
      class="inline-flex shrink-0 items-center rounded border border-dcr-plasmid-border bg-dcr-plasmid-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-plasmid-fg uppercase">
      plasmid
    </span>
  `,
}

const renderAvailability = (inStock: boolean): TemplateResult =>
  pipe(
    inStock,
    Bmatch(
      () => html`
        <span
          part="availability"
          class="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-dcr-unavailable-fg">
          <span
            aria-hidden="true"
            class="h-2 w-2 rounded-full bg-dcr-unavailable-dot"></span>
          Out of stock
        </span>
      `,
      () => html`
        <span
          part="availability"
          class="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-dcr-available-fg">
          <span
            aria-hidden="true"
            class="h-2 w-2 rounded-full bg-dcr-available-dot"></span>
          Available
        </span>
      `,
    ),
  )

const getViewButtonClass = (isActive: boolean): string =>
  classWhen(
    isActive,
    "bg-dcr-active-bg text-dcr-accent",
    "bg-transparent text-dcr-muted hover:bg-dcr-hover-bg hover:text-dcr-ink",
  )

const renderViewSwitcher = (
  showViewSwitcher: boolean,
  activeView: CatalogViewMode,
  callbacks: CatalogViewCallbacks,
): TemplateResult | typeof nothing =>
  whenTemplate(
    showViewSwitcher,
    () => html`
      <div
        part="view-switcher"
        role="group"
        aria-label="catalog view mode"
        class="inline-flex overflow-hidden rounded-dcr-btn border border-dcr-border bg-dcr-surface">
        <button
          type="button"
          part="view-button"
          aria-pressed=${toAriaBool(activeView === "list")}
          @click=${callbacks.onViewModeChange("list")}
          class="cursor-pointer px-3 py-1.5 text-xs font-semibold transition-colors ${getViewButtonClass(activeView === "list")}">
          List
        </button>
        <button
          type="button"
          part="view-button"
          aria-pressed=${toAriaBool(activeView === "table")}
          @click=${callbacks.onViewModeChange("table")}
          class="cursor-pointer border-l border-dcr-border px-3 py-1.5 text-xs font-semibold transition-colors ${getViewButtonClass(activeView === "table")}">
          Table
        </button>
      </div>
    `,
  )

const renderHeader = (
  model: CatalogViewModel,
): TemplateResult | typeof nothing => {
  const cleanHeading = Strim(model.heading)
  const hasHeading = isNonEmptyString(cleanHeading)
  return whenTemplate(
    hasHeading || model.showViewSwitcher,
    () => html`
      <div
        part="header"
        class="mb-4 flex flex-wrap items-center justify-between gap-3">
        ${whenTemplate(
          hasHeading,
          () => html`
            <h2
              part="heading"
              class="text-2xl font-bold tracking-[-0.02em] text-dcr-ink">
              ${cleanHeading}
            </h2>
          `,
        )}
        ${renderViewSwitcher(
          model.showViewSwitcher,
          model.state.view,
          model.callbacks,
        )}
      </div>
    `,
  )
}

const renderSearchInput = (
  model: CatalogViewModel,
): TemplateResult | typeof nothing =>
  whenTemplate(
    model.showSearch,
    () => html`
      <div
        part="search-bar"
        class="dcr-search-surface mb-4 flex items-center gap-2.5 rounded-dcr-bar border border-dcr-border bg-dcr-surface px-3.5 py-2.5 transition-all">
        ${renderSearchIcon()}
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
        ${whenTemplate(
          isNonEmptyString(model.state.searchInputValue),
          () => html`
            <button
              type="button"
              part="search-clear"
              aria-label="clear catalog filter"
              @click=${model.callbacks.onSearchClear}
              class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-dcr-muted transition-colors hover:bg-dcr-hover-bg hover:text-dcr-ink">
              ${renderClearIcon()}
            </button>
          `,
        )}
      </div>
    `,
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

const renderEntityPill = (
  activeEntity: CatalogEntityFilter,
  callbacks: CatalogViewCallbacks,
): ((option: EntityTabOption) => TemplateResult) => {
  const renderPill = (option: EntityTabOption): TemplateResult => {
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
  return renderPill
}

const renderGroupPill = (
  activeGroup: CatalogGroupFilter,
  callbacks: CatalogViewCallbacks,
): ((option: CatalogGroupOption) => TemplateResult) => {
  const renderPill = (option: CatalogGroupOption): TemplateResult => {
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
  return renderPill
}

const renderFilterRibbon = (
  model: CatalogViewModel,
): TemplateResult | typeof nothing =>
  whenTemplate(model.showFilters, () => {
    const groupOptions = getGroupOptionsForEntity(model.state.entity)
    return html`
      <div part="filters" class="mb-4 flex flex-col gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="stock entity filter"
            class="flex flex-wrap items-center gap-2">
            ${pipe(
              ENTITY_TAB_OPTIONS,
              RAmap(renderEntityPill(model.state.entity, model.callbacks)),
            )}
          </div>
          <span
            aria-hidden="true"
            class="mx-1 h-5 w-px bg-dcr-border"></span>
          <button
            type="button"
            part="stock-toggle"
            aria-pressed=${toAriaBool(model.state.onlyInStock)}
            @click=${model.callbacks.onOnlyInStockToggle}
            class="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${getEntityPillClass(model.state.onlyInStock)}">
            Available items only
          </button>
        </div>
        ${whenTemplate(
          RAisNonEmpty(groupOptions),
          () => html`
            <div
              role="group"
              aria-label="stock group filter"
              class="flex flex-wrap items-center gap-2">
              ${pipe(
                groupOptions,
                RAmap(renderGroupPill(model.state.group, model.callbacks)),
              )}
            </div>
          `,
        )}
      </div>
    `
  })

const renderSummaryBar = (
  model: CatalogViewModel,
): TemplateResult | typeof nothing => {
  const { state, minChars } = model
  return whenTemplate(
    state.status === "ready" || state.status === "loadingMore",
    () => {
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
    },
  )
}

const hasVisibleMatchValue = (matchInfo: SearchMatchInfo): boolean =>
  matchInfo.showValue && isNonEmptyString(Strim(matchInfo.displayText))

const renderMatchFooter = (matchInfo: SearchMatchInfo): TemplateResult => html`
  <div
    part="match-footer"
    class="border-t border-dcr-border bg-dcr-strip px-4 py-2 text-xs text-dcr-muted">
    <span class="font-semibold text-dcr-ink">
      Matches ${matchInfo.fieldLabel}
    </span>
    ${whenTemplate(
      hasVisibleMatchValue(matchInfo),
      () => html`
        <span class="ml-1.5 italic">
          “${renderBioMarkup(matchInfo.displayText)}”
        </span>
      `,
    )}
  </div>
`

const renderSummaryText = (
  summaryText: string,
  emptyFallback: TemplateResult,
): TemplateResult | string =>
  pipe(
    isNonEmptyString(summaryText),
    Bmatch(
      () => emptyFallback,
      () => renderBioMarkup(summaryText),
    ),
  )

const renderCardItem = (
  target: DcrTarget,
  callbacks: CatalogViewCallbacks,
): ((entry: CatalogEntry) => TemplateResult) => {
  const renderCard = (entry: CatalogEntry): TemplateResult => {
    const summaryText = pipe(entry.summary, truncateText(SUMMARY_MAX_CHARS))
    return html`
      <article
        part="card"
        class="dcr-card dcr-surface-card overflow-hidden rounded-dcr-bar border border-dcr-border bg-dcr-surface transition-colors">
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-dcr-border bg-dcr-strip px-4 py-2.5">
          <div class="flex min-w-0 flex-wrap items-center gap-2.5">
            ${ENTITY_BADGE_RENDERERS[entry.entity]()}
            <a
              part="item-link"
              href=${entry.href}
              target=${target}
              rel=${toRelAttr(target)}
              @click=${callbacks.onItemClick(entry)}
              class="text-sm font-bold text-dcr-accent no-underline hover:underline">
              ${renderBioMarkup(entry.title)}
            </a>
            <span class="text-xs text-dcr-muted">${entry.id}</span>
          </div>
          ${renderAvailability(entry.inStock)}
        </div>
        <div class="px-4 py-3 text-sm leading-relaxed text-dcr-ink">
          ${renderSummaryText(
            summaryText,
            html`<span class="text-dcr-muted">No summary available.</span>`,
          )}
        </div>
        ${fromOptionTemplate(entry.match, renderMatchFooter)}
      </article>
    `
  }
  return renderCard
}

const renderTableMatchCell = (
  entry: CatalogEntry,
): TemplateResult => html`
  <td class="px-4 py-3 align-top text-xs text-dcr-ink">
    ${pipe(
      entry.match,
      Omatch<SearchMatchInfo, TemplateResult | string>(
        () => "—",
        (matchInfo) => html`
          <span class="font-semibold">${matchInfo.fieldLabel}</span>
          ${whenTemplate(
            hasVisibleMatchValue(matchInfo),
            () => html`
              <span class="block text-dcr-muted">
                ${renderBioMarkup(matchInfo.displayText)}
              </span>
            `,
          )}
        `,
      ),
    )}
  </td>
`

const renderTableRow = (
  showMatchColumn: boolean,
  target: DcrTarget,
  callbacks: CatalogViewCallbacks,
): ((entry: CatalogEntry) => TemplateResult) => {
  const renderRow = (entry: CatalogEntry): TemplateResult => {
    const summaryText = pipe(entry.summary, truncateText(120))
    return html`
      <tr
        part="row"
        class="border-t border-dcr-border transition-colors hover:bg-dcr-hover-bg">
        <td class="px-4 py-3 align-top">
          <div class="flex items-start gap-2.5">
            <span class="pt-0.5">${ENTITY_BADGE_RENDERERS[entry.entity]()}</span>
            <div class="min-w-0">
              <a
                part="item-link"
                href=${entry.href}
                target=${target}
                rel=${toRelAttr(target)}
                @click=${callbacks.onItemClick(entry)}
                class="block text-sm font-bold break-words text-dcr-accent no-underline hover:underline">
                ${renderBioMarkup(entry.title)}
              </a>
              <span class="mt-0.5 block text-xs text-dcr-muted">${entry.id}</span>
            </div>
          </div>
        </td>
        ${whenTemplate(showMatchColumn, () => renderTableMatchCell(entry))}
        <td class="px-4 py-3 align-top text-xs leading-relaxed text-dcr-ink">
          ${renderSummaryText(
            summaryText,
            html`<span class="text-dcr-muted">—</span>`,
          )}
        </td>
        <td class="px-4 py-3 align-top whitespace-nowrap">
          ${renderAvailability(entry.inStock)}
        </td>
      </tr>
    `
  }
  return renderRow
}

const renderListEntries = (model: CatalogViewModel): TemplateResult => html`
  <div part="list" class="flex flex-col gap-3">
    ${pipe(
      model.state.entries,
      RAmap(renderCardItem(model.target, model.callbacks)),
    )}
  </div>
`

const renderTableEntries = (model: CatalogViewModel): TemplateResult => {
  const searchActive = isSearchMode(model.state.query, model.minChars)
  return html`
    <div
      part="table-container"
      class="dcr-surface-card overflow-x-auto rounded-dcr-bar border border-dcr-border bg-dcr-surface">
      <table part="table" class="w-full border-collapse text-left">
        <thead part="table-head" class="bg-dcr-strip text-xs text-dcr-muted">
          <tr>
            <th class="px-4 py-3 font-semibold uppercase tracking-wide">
              Stock
            </th>
            ${whenTemplate(
              searchActive,
              () => html`
                <th class="px-4 py-3 font-semibold uppercase tracking-wide">
                  Matched Field
                </th>
              `,
            )}
            <th class="px-4 py-3 font-semibold uppercase tracking-wide">
              Summary
            </th>
            <th class="px-4 py-3 font-semibold uppercase tracking-wide">
              Availability
            </th>
          </tr>
        </thead>
        <tbody>
          ${pipe(
            model.state.entries,
            RAmap(renderTableRow(searchActive, model.target, model.callbacks)),
          )}
        </tbody>
      </table>
    </div>
  `
}

const VIEW_MODE_RENDERERS: Readonly<
  Record<CatalogViewMode, (model: CatalogViewModel) => TemplateResult>
> = {
  list: renderListEntries,
  table: renderTableEntries,
}

const renderLoadMoreButton = (
  model: CatalogViewModel,
): TemplateResult | typeof nothing =>
  whenTemplate(hasMorePages(model.state, model.minChars), () => {
    const isLoadingMore = model.state.status === "loadingMore"
    return html`
      <div class="mt-4 flex justify-center">
        <button
          type="button"
          part="load-more"
          ?disabled=${isLoadingMore}
          @click=${model.callbacks.onLoadMore}
          class="cursor-pointer rounded-dcr-btn border border-dcr-accent-hover bg-dcr-accent px-5 py-2 text-sm font-semibold text-dcr-accent-fg transition-colors hover:bg-dcr-accent-hover disabled:cursor-wait disabled:opacity-65">
          ${classWhen(isLoadingMore, "Loading more…", "Load more stocks")}
        </button>
      </div>
    `
  })

const renderEmptyState = (): TemplateResult => html`
  <div
    part="empty"
    class="rounded-dcr-bar border border-dashed border-dcr-border bg-dcr-strip px-6 py-10 text-center text-sm text-dcr-muted">
    No matching strains or plasmids found. Try adjusting your search term or filters.
  </div>
`

const renderSkeletonCards = (): TemplateResult => html`
  <div part="loading" role="status" aria-label="Loading catalog" class="flex flex-col gap-3">
    <div class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
    <div class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
    <div class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
  </div>
`

const renderErrorState = (model: CatalogViewModel): TemplateResult => html`
  <div
    part="error"
    role="alert"
    class="rounded-dcr-bar border border-dcr-border bg-dcr-surface px-6 py-8 text-center">
    <p class="mb-3 text-sm text-dcr-muted">
      ${pipe(
        model.state.errorMessage,
        OgetOrElse(constant("Unable to load catalog entries right now.")),
      )}
    </p>
    <button
      type="button"
      part="retry-button"
      @click=${model.callbacks.onRetry}
      class="cursor-pointer rounded-dcr-btn border border-dcr-accent-hover bg-dcr-accent px-4 py-1.5 text-xs font-semibold text-dcr-accent-fg transition-colors hover:bg-dcr-accent-hover">
      Try again
    </button>
  </div>
`

const renderReadyOrLoadingMore = (model: CatalogViewModel): TemplateResult =>
  pipe(
    model.state.entries,
    RAisNonEmpty,
    Bmatch(
      renderEmptyState,
      () => html`
        ${VIEW_MODE_RENDERERS[model.state.view](model)}
        ${renderLoadMoreButton(model)}
      `,
    ),
  )

const BODY_STATUS_RENDERERS: Readonly<
  Record<CatalogStatus, (model: CatalogViewModel) => TemplateResult>
> = {
  idle: renderEmptyState,
  loading: renderSkeletonCards,
  loadingMore: renderReadyOrLoadingMore,
  ready: renderReadyOrLoadingMore,
  error: renderErrorState,
}

/**
 * Pure Lit template renderer for `<dcr-catalog-list>`.
 */
const renderCatalogListView = (model: CatalogViewModel): TemplateResult => html`
  <section class="dcr-catalog-root mx-auto w-full text-dcr-ink">
    ${renderHeader(model)}
    ${renderSearchInput(model)}
    ${renderFilterRibbon(model)}
    ${renderSummaryBar(model)}
    ${BODY_STATUS_RENDERERS[model.state.status](model)}
  </section>
`

export { renderCatalogListView }
export type { CatalogViewCallbacks, CatalogViewModel }
