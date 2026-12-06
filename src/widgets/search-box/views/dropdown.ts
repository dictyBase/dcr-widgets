import { match as Bmatch } from "fp-ts/boolean"
import { constant, flow, pipe } from "fp-ts/function"
import {
  apS as IdapS,
  bindTo as IdbindTo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import { getOrElse as OgetOrElse } from "fp-ts/Option"
import {
  apS as RAapS,
  isNonEmpty as RAisNonEmpty,
  map as RAmap,
  mapWithIndex as RAmapWithIndex,
  of as RAof,
} from "fp-ts/ReadonlyArray"
import { trim as Strim } from "fp-ts/string"
import { html, type TemplateResult } from "lit"

import { match, matchRefinement, minStringLength } from "../../../shared/fp"
import {
  classWhen,
  guardView,
  renderEntityBadge,
  toAriaBool,
  toRelAttr,
  type TemplateView,
} from "../../../shared/lit"
import { resolveCatalogHref } from "../../../shared/url"
import type {
  CatalogFooterNavItem,
  DcrTarget,
  EntityNavItem,
  NavItem,
  SearchStatus,
} from "../types"
import type { SearchBoxViewReady, ViewCallbacks, ViewModel } from "./types"

type IndexedNavItem = Readonly<{ index: number; item: NavItem }>

type DropdownOptionContext = IndexedNavItem &
  Readonly<{
    activeIndex: number
    target: DcrTarget
    callbacks: ViewCallbacks
  }>

type EntityOptionContext = Omit<DropdownOptionContext, "item"> &
  Readonly<{ item: EntityNavItem }>

type FooterOptionContext = Omit<DropdownOptionContext, "item"> &
  Readonly<{ item: CatalogFooterNavItem }>

const isEntityOptionContext = (
  ctx: DropdownOptionContext,
): ctx is EntityOptionContext => ctx.item.kind === "entity"

const isFooterOptionContext = (
  ctx: DropdownOptionContext,
): ctx is FooterOptionContext => ctx.item.kind === "catalogFooter"

const toIndexedNavItem = (index: number, item: NavItem): IndexedNavItem => {
  return { index, item }
}

const renderEntityOptionContent = (item: EntityNavItem): TemplateResult => html`
  <span class="pt-0.5">${renderEntityBadge(item.entity)}</span>
  <span class="min-w-0 flex-1">
    <span class="block text-[0.92rem] font-semibold break-words text-dcr-accent">
      ${item.descriptor}
    </span>
    <span class="mt-0.5 block text-[0.8rem] text-dcr-muted">
      ${item.subtitle}
    </span>
  </span>
`

const renderEntityOption = ({
  item,
  index,
  activeIndex,
  target,
  callbacks,
}: EntityOptionContext): TemplateResult => {
  const isActive = index === activeIndex
  const dividerClass = classWhen(
    item.showTopDivider,
    "border-t-2 border-dcr-border",
    "border-t border-dcr-border/70",
  )
  const activeClass = classWhen(
    isActive,
    "dcr-row-active bg-dcr-active-bg hover:bg-dcr-active-bg",
    "bg-transparent hover:bg-dcr-hover-bg",
  )

  return html`
    <a
      id="dcr-option-${index}"
      part="item"
      role="option"
      aria-selected=${toAriaBool(isActive)}
      href=${item.href}
      target=${target}
      rel=${toRelAttr(target)}
      @mouseenter=${callbacks.onItemHover(index)}
      @click=${callbacks.onItemClick(item)}
      class="flex items-start gap-3 px-4 py-3 no-underline transition-colors first:border-t-0 ${dividerClass} ${activeClass}">
      ${renderEntityOptionContent(item)}
    </a>
  `
}

const renderFooterOption = ({
  item,
  index,
  activeIndex,
  target,
  callbacks,
}: FooterOptionContext): TemplateResult => {
  const isActive = index === activeIndex
  const activeClass = classWhen(
    isActive,
    "dcr-row-active bg-dcr-active-bg text-dcr-accent-hover",
    "bg-dcr-strip text-dcr-accent",
  )
  return html`
    <a
      id="dcr-option-${index}"
      part="footer-link"
      role="option"
      aria-selected=${toAriaBool(isActive)}
      href=${item.href}
      target=${target}
      rel=${toRelAttr(target)}
      @mouseenter=${callbacks.onItemHover(index)}
      @click=${callbacks.onItemClick(item)}
      class="block border-t border-dcr-border px-4 py-3 text-[0.84rem] font-semibold no-underline transition-colors hover:bg-dcr-hover-bg hover:underline ${activeClass}">
      ${item.label}
    </a>
  `
}

const renderDropdownOption = match<DropdownOptionContext, TemplateResult>(
  html``,
  [
    matchRefinement(isEntityOptionContext, renderEntityOption),
    matchRefinement(isFooterOptionContext, renderFooterOption),
  ],
)

const renderOptionList = (model: ViewModel): ReadonlyArray<TemplateResult> =>
  pipe(
    model.navItems,
    RAmapWithIndex(toIndexedNavItem),
    RAapS("activeIndex", RAof(model.state.activeIndex)),
    RAapS("target", RAof(model.target)),
    RAapS("callbacks", RAof(model.callbacks)),
    RAmap(renderDropdownOption),
  )

const resolveActiveQuery = (model: ViewModel): string =>
  pipe(
    model.state.searchTerm,
    minStringLength(model.minChars),
    Bmatch(
      () => Strim(model.state.inputValue),
      () => model.state.searchTerm,
    ),
  )

const renderEmptyState = (model: ViewModel): TemplateResult => html`
  <div class="px-4 py-6 text-center text-sm text-dcr-muted">
    No strains or plasmids found for “${resolveActiveQuery(model)}”
  </div>
`

const renderLoadingState = (): TemplateResult => html`
  <div role="status" class="px-4 py-6 text-center text-sm text-dcr-muted">
    Searching Dicty Stock Center…
  </div>
`

type ErrorFooterSeed = Readonly<{ model: ViewModel }>
type ErrorFooterWithQuery = ErrorFooterSeed & Readonly<{ activeQuery: string }>
type ErrorFooterWithItem = ErrorFooterWithQuery &
  Readonly<{ item: CatalogFooterNavItem }>
type ErrorFooterWithTarget = ErrorFooterWithItem &
  Readonly<{ target: DcrTarget }>

const toFallbackItem = ({
  model,
  activeQuery,
}: ErrorFooterWithQuery): CatalogFooterNavItem => {
  const item: CatalogFooterNavItem = {
    kind: "catalogFooter",
    label: `Search “${activeQuery}” in Dicty Stock Center →`,
    href: resolveCatalogHref(model.urlConfig, activeQuery),
  }
  return item
}

const renderErrorFooter: (model: ViewModel) => TemplateResult = flow(
  IdbindTo("model"),
  Idlet("activeQuery", ({ model }: ErrorFooterSeed) =>
    resolveActiveQuery(model),
  ),
  Idlet("item", toFallbackItem),
  Idlet("target", ({ model }: ErrorFooterWithItem) => model.target),
  Idlet("callbacks", ({ model }: ErrorFooterWithTarget) => model.callbacks),
  IdapS("index", 0),
  IdapS("activeIndex", -1),
  Idmap(renderFooterOption),
)

const renderErrorState = (model: ViewModel): TemplateResult => html`
  <div>
    <div class="px-4 pt-3.5 pb-2 text-xs text-dcr-muted">
      ${pipe(
        model.state.errorMessage,
        OgetOrElse(constant("Live suggestions unavailable.")),
      )}
    </div>
    ${renderErrorFooter(model)}
  </div>
`

const renderReadyState = (model: ViewModel): TemplateResult =>
  pipe(
    model.navItems,
    RAisNonEmpty,
    Bmatch(
      () => renderEmptyState(model),
      () => html`${renderOptionList(model)}`,
    ),
  )

const DROPDOWN_STATUS_RENDERERS: Readonly<
  Record<SearchStatus, (model: ViewModel) => TemplateResult>
> = {
  idle: renderEmptyState,
  loading: renderLoadingState,
  error: renderErrorState,
  ready: renderReadyState,
}

const renderDropdownListbox: TemplateView<SearchBoxViewReady> = ({
  model,
}) => html`
  <div
    id="dcr-results-listbox"
    part="dropdown"
    role="listbox"
    aria-label="Dicty Stock Center search suggestions"
    class="dcr-dropdown-surface absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-dcr-dropdown border border-dcr-border bg-dcr-surface">
    ${DROPDOWN_STATUS_RENDERERS[model.state.status](model)}
  </div>
`

const renderDropdownPanel: TemplateView<SearchBoxViewReady> = pipe(
  renderDropdownListbox,
  guardView(({ dropdownOpen }: SearchBoxViewReady) => dropdownOpen),
)

export { renderDropdownPanel }
