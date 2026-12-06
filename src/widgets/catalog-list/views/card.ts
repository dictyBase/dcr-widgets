import { pipe } from "fp-ts/function"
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
  fromOptionTemplate,
  renderEntityBadge,
  toRelAttr,
  whenTemplate,
  wrapView,
  type TemplateNode,
  type TemplateView,
} from "../../../shared/lit"
import { SUMMARY_MAX_CHARS, type SearchMatchInfo } from "../types"
import {
  hasVisibleMatchValue,
  renderAvailability,
  renderSummaryText,
} from "./icons"
import type { CardItemContext, CatalogViewModel } from "./types"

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

const renderCardTitleGroup: TemplateView<CardItemContext> = ({
  entry,
  target,
  callbacks,
}) => html`
  <div class="flex min-w-0 flex-wrap items-center gap-2.5">
    ${renderEntityBadge(entry.entity)}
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
`

const renderCardAvailability: TemplateView<CardItemContext> = ({ entry }) =>
  renderAvailability(entry.inStock)

const asCardHeader = (body: TemplateNode): TemplateResult => html`
  <div
    class="flex flex-wrap items-center justify-between gap-2 border-b border-dcr-border bg-dcr-strip px-4 py-2.5">
    ${body}
  </div>
`

const renderCardHeader = pipe(
  [renderCardTitleGroup, renderCardAvailability],
  foldViews,
  wrapView(asCardHeader),
)

const renderCardSummary: TemplateView<CardItemContext> = ({ entry }) => html`
  <div class="px-4 py-3 text-sm leading-relaxed text-dcr-ink">
    ${renderSummaryText(
      pipe(entry.summary, truncateText(SUMMARY_MAX_CHARS)),
      html`<span class="text-dcr-muted">No summary available.</span>`,
    )}
  </div>
`

const renderCardMatch: TemplateView<CardItemContext> = ({ entry }) =>
  fromOptionTemplate(entry.match, renderMatchFooter)

const asCardArticle = (body: TemplateNode): TemplateResult => html`
  <article
    part="card"
    class="dcr-card dcr-surface-card overflow-hidden rounded-dcr-bar border border-dcr-border bg-dcr-surface transition-colors">
    ${body}
  </article>
`

const renderCardItem = pipe(
  [renderCardHeader, renderCardSummary, renderCardMatch],
  foldViews,
  wrapView(asCardArticle),
)

const renderListEntries = (model: CatalogViewModel): TemplateResult => html`
  <div part="list" class="flex flex-col gap-3">
    ${pipe(
      model.state.entries,
      RAbindTo("entry"),
      RAapS("target", RAof(model.target)),
      RAapS("callbacks", RAof(model.callbacks)),
      RAmap(renderCardItem),
    )}
  </div>
`

export { renderListEntries }
