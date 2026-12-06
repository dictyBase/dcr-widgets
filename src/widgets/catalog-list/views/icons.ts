import { match as Bmatch } from "fp-ts/boolean"
import { pipe } from "fp-ts/function"
import { trim as Strim } from "fp-ts/string"
import { html, type TemplateResult } from "lit"

import { renderBioMarkup } from "../../../shared/format-bio"
import { isNonEmptyString } from "../../../shared/fp"
import type { SearchMatchInfo } from "../types"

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

const renderOutOfStockBadge = (): TemplateResult => html`
  <span
    part="availability"
    class="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-dcr-unavailable-fg">
    <span
      aria-hidden="true"
      class="h-2 w-2 rounded-full bg-dcr-unavailable-dot"></span>
    Out of stock
  </span>
`

const renderAvailableBadge = (): TemplateResult => html`
  <span
    part="availability"
    class="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-dcr-available-fg">
    <span
      aria-hidden="true"
      class="h-2 w-2 rounded-full bg-dcr-available-dot"></span>
    Available
  </span>
`

const renderAvailability = (inStock: boolean): TemplateResult =>
  pipe(inStock, Bmatch(renderOutOfStockBadge, renderAvailableBadge))

const hasVisibleMatchValue = (matchInfo: SearchMatchInfo): boolean =>
  matchInfo.showValue && isNonEmptyString(Strim(matchInfo.displayText))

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

export {
  hasVisibleMatchValue,
  renderAvailability,
  renderClearIcon,
  renderSearchIcon,
  renderSummaryText,
}
