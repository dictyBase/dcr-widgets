import { pipe } from "fp-ts/function"
import { match as Omatch } from "fp-ts/Option"
import {
  apS as RAapS,
  bindTo as RAbindTo,
  map as RAmap,
  of as RAof,
} from "fp-ts/ReadonlyArray"
import { html, type TemplateResult } from "lit"

import { renderBioMarkup, truncateText } from "../../../shared/format-bio"
import {
  foldViews,
  guardView,
  renderEntityBadge,
  toRelAttr,
  whenTemplate,
  wrapView,
  type TemplateNode,
  type TemplateView,
} from "../../../shared/lit"
import { isSearchMode } from "../state"
import type { SearchMatchInfo } from "../types"
import {
  hasVisibleMatchValue,
  renderAvailability,
  renderSummaryText,
} from "./icons"
import type { CatalogViewModel, TableRowContext } from "./types"

const renderTableStockCell: TemplateView<TableRowContext> = ({
  entry,
  target,
  callbacks,
}) => html`
  <td class="px-4 py-3 align-top">
    <div class="flex items-start gap-2.5">
      <span class="pt-0.5">${renderEntityBadge(entry.entity)}</span>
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
`

const renderTableMatchCell: TemplateView<TableRowContext> = pipe(
  ({ entry }: TableRowContext) => html`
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
  `,
  guardView(({ showMatchColumn }: TableRowContext) => showMatchColumn),
)

const renderTableSummaryCell: TemplateView<TableRowContext> = ({
  entry,
}) => html`
  <td class="px-4 py-3 align-top text-xs leading-relaxed text-dcr-ink">
    ${renderSummaryText(
      pipe(entry.summary, truncateText(120)),
      html`<span class="text-dcr-muted">—</span>`,
    )}
  </td>
`

const renderTableAvailabilityCell: TemplateView<TableRowContext> = ({
  entry,
}) => html`
  <td class="px-4 py-3 align-top whitespace-nowrap">
    ${renderAvailability(entry.inStock)}
  </td>
`

const asTableRow = (body: TemplateNode): TemplateResult => html`
  <tr
    part="row"
    class="border-t border-dcr-border transition-colors hover:bg-dcr-hover-bg">
    ${body}
  </tr>
`

const renderTableRow = pipe(
  [
    renderTableStockCell,
    renderTableMatchCell,
    renderTableSummaryCell,
    renderTableAvailabilityCell,
  ],
  foldViews,
  wrapView(asTableRow),
)

type TableViewContext = Readonly<{
  model: CatalogViewModel
  searchActive: boolean
}>

const renderTableHead: TemplateView<TableViewContext> = ({
  searchActive,
}) => html`
  <thead part="table-head" class="bg-dcr-strip text-xs text-dcr-muted">
    <tr>
      <th class="px-4 py-3 font-semibold uppercase tracking-wide">Stock</th>
      ${whenTemplate(
        searchActive,
        () => html`
          <th class="px-4 py-3 font-semibold uppercase tracking-wide">
            Matched Field
          </th>
        `,
      )}
      <th class="px-4 py-3 font-semibold uppercase tracking-wide">Summary</th>
      <th class="px-4 py-3 font-semibold uppercase tracking-wide">
        Availability
      </th>
    </tr>
  </thead>
`

const renderTableBody: TemplateView<TableViewContext> = ({
  model,
  searchActive,
}) => html`
  <tbody>
    ${pipe(
      model.state.entries,
      RAbindTo("entry"),
      RAapS("showMatchColumn", RAof(searchActive)),
      RAapS("target", RAof(model.target)),
      RAapS("callbacks", RAof(model.callbacks)),
      RAmap(renderTableRow),
    )}
  </tbody>
`

const asTableShell = (body: TemplateNode): TemplateResult => html`
  <div
    part="table-container"
    class="dcr-surface-card overflow-x-auto rounded-dcr-bar border border-dcr-border bg-dcr-surface">
    <table part="table" class="w-full border-collapse text-left">
      ${body}
    </table>
  </div>
`

const renderTableShell = pipe(
  [renderTableHead, renderTableBody],
  foldViews,
  wrapView(asTableShell),
)

const renderTableEntries = (model: CatalogViewModel): TemplateResult =>
  renderTableShell({
    model,
    searchActive: isSearchMode(model.state.query, model.minChars),
  })

export { renderTableEntries }
