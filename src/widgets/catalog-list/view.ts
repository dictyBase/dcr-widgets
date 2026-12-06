import { match as Bmatch } from "fp-ts/boolean"
import { constant, pipe } from "fp-ts/function"
import { getOrElse as OgetOrElse } from "fp-ts/Option"
import { isNonEmpty as RAisNonEmpty } from "fp-ts/ReadonlyArray"
import { html, type TemplateResult } from "lit"

import {
  classWhen,
  foldViews,
  guardView,
  wrapView,
  type TemplateNode,
  type TemplateView,
} from "../../shared/lit"
import { hasMorePages } from "./state"
import type { CatalogStatus, CatalogViewMode } from "./types"
import { renderListEntries } from "./views/card"
import {
  renderFilterRibbon,
  renderHeader,
  renderSearchInput,
  renderSummaryBar,
} from "./views/controls"
import { renderTableEntries } from "./views/table"
import type { CatalogViewCallbacks, CatalogViewModel } from "./views/types"

const VIEW_MODE_RENDERERS: Readonly<
  Record<CatalogViewMode, (model: CatalogViewModel) => TemplateResult>
> = {
  list: renderListEntries,
  table: renderTableEntries,
}

const renderLoadMoreButtonView: TemplateView<CatalogViewModel> = (model) => {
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
}

const renderLoadMoreButton: TemplateView<CatalogViewModel> = pipe(
  renderLoadMoreButtonView,
  guardView(({ state, minChars }: CatalogViewModel) =>
    hasMorePages(state, minChars),
  ),
)

const renderEmptyState: TemplateView<CatalogViewModel> = () => html`
  <div
    part="empty"
    class="rounded-dcr-bar border border-dashed border-dcr-border bg-dcr-strip px-6 py-10 text-center text-sm text-dcr-muted">
    No matching strains or plasmids found. Try adjusting your search term or
    filters.
  </div>
`

const renderSkeletonCards: TemplateView<CatalogViewModel> = () => html`
  <div
    part="loading"
    role="status"
    aria-label="Loading catalog"
    class="flex flex-col gap-3">
    <div
      class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
    <div
      class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
    <div
      class="h-24 animate-pulse rounded-dcr-bar border border-dcr-border bg-dcr-strip"></div>
  </div>
`

const renderErrorState: TemplateView<CatalogViewModel> = (model) => html`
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

const renderEntriesWithLoadMore: TemplateView<CatalogViewModel> = foldViews([
  (model: CatalogViewModel) => VIEW_MODE_RENDERERS[model.state.view](model),
  renderLoadMoreButton,
])

const renderReadyOrLoadingMore: TemplateView<CatalogViewModel> = (model) =>
  pipe(
    model.state.entries,
    RAisNonEmpty,
    Bmatch(
      () => renderEmptyState(model),
      () => renderEntriesWithLoadMore(model),
    ),
  )

const BODY_STATUS_RENDERERS: Readonly<
  Record<CatalogStatus, TemplateView<CatalogViewModel>>
> = {
  idle: renderEmptyState,
  loading: renderSkeletonCards,
  loadingMore: renderReadyOrLoadingMore,
  ready: renderReadyOrLoadingMore,
  error: renderErrorState,
}

const renderBodyContent: TemplateView<CatalogViewModel> = (model) =>
  BODY_STATUS_RENDERERS[model.state.status](model)

const asCatalogSection = (body: TemplateNode): TemplateResult => html`
  <section class="dcr-catalog-root mx-auto w-full text-dcr-ink">
    ${body}
  </section>
`

/**
 * Pure Lit template renderer for `<dcr-catalog-list>`.
 */
const renderCatalogListView: (model: CatalogViewModel) => TemplateResult = pipe(
  [
    renderHeader,
    renderSearchInput,
    renderFilterRibbon,
    renderSummaryBar,
    renderBodyContent,
  ],
  foldViews,
  wrapView(asCatalogSection),
)

export { renderCatalogListView }
export type { CatalogViewCallbacks, CatalogViewModel }
