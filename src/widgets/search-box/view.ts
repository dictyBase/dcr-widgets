import { match as Bmatch } from "fp-ts/boolean"
import { constant, pipe, type LazyArg } from "fp-ts/function"
import { getOrElse as OgetOrElse } from "fp-ts/Option"
import {
  isNonEmpty as RAisNonEmpty,
  mapWithIndex as RAmapWithIndex,
} from "fp-ts/ReadonlyArray"
import { lookup as RRlookup } from "fp-ts/ReadonlyRecord"
import { trim as Strim } from "fp-ts/string"
import { html, nothing, type TemplateResult } from "lit"
import { ifDefined } from "lit/directives/if-defined.js"

import { isNonEmptyString, minStringLength } from "../../shared/fp"
import {
  classWhen,
  toAriaBool,
  toRelAttr,
  whenTemplate,
} from "../../shared/lit"
import { type DcrUrlConfig, resolveCatalogHref } from "../../shared/url"
import { isDropdownVisible } from "./state"
import {
  foldNavItem,
  type CatalogFooterNavItem,
  type DcrSize,
  type DcrTarget,
  type EntityNavItem,
  type NavItem,
  type SearchBoxState,
  type SearchStatus,
  type StockEntityKind,
} from "./types"

type SizeTokens = Readonly<{
  barClass: string
  inputClass: string
  submitClass: string
  clearClass: string
}>

type ViewCallbacks = Readonly<{
  onInput: (event: Event) => void
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent) => void
  onClear: () => void
  onSubmit: (event: Event) => void
  onItemClick: (item: NavItem) => (event: MouseEvent) => void
  onItemHover: (index: number) => () => void
  onBackdropClick: () => void
}>

type ViewModel = Readonly<{
  state: SearchBoxState
  navItems: ReadonlyArray<NavItem>
  placeholder: string
  urlConfig: DcrUrlConfig
  minChars: number
  size: DcrSize
  target: DcrTarget
  showHero: boolean
  backdrop: boolean
  callbacks: ViewCallbacks
}>

const SIZE_TOKENS: Readonly<Record<DcrSize, SizeTokens>> = {
  lg: {
    barClass: "h-[70px] px-4",
    inputClass: "text-[1.15rem] sm:text-[1.25rem]",
    submitClass: "h-11 w-11",
    clearClass: "h-8 w-8",
  },
  md: {
    barClass: "h-12 px-3.5",
    inputClass: "text-base",
    submitClass: "h-9 w-9",
    clearClass: "h-7 w-7",
  },
  sm: {
    barClass: "h-[38px] px-2.5",
    inputClass: "text-sm",
    submitClass: "h-7 w-7",
    clearClass: "h-6 w-6",
  },
}

const resolveSizeTokens = (size: string): SizeTokens =>
  pipe(
    SIZE_TOKENS,
    RRlookup(size),
    OgetOrElse(constant(SIZE_TOKENS.lg)),
  )

const renderSearchIcon = (): TemplateResult => html`
  <svg
    class="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true">
    <circle cx="11" cy="11" r="7"></circle>
    <path d="m20 20-3.5-3.5"></path>
  </svg>
`

const renderSpinnerIcon = (): TemplateResult => html`
  <svg
    class="h-5 w-5 animate-spin"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true">
    <circle
      class="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      stroke-width="3"></circle>
    <path
      class="opacity-90"
      fill="currentColor"
      d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4z"></path>
  </svg>
`

const renderSubmitGlyph = (isLoading: boolean): TemplateResult =>
  pipe(isLoading, Bmatch(renderSearchIcon, renderSpinnerIcon))

const renderClearIcon = (): TemplateResult => html`
  <svg
    class="h-4 w-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true">
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </svg>
`

const renderHeroSection = (showHero: boolean): TemplateResult | typeof nothing =>
  whenTemplate(
    showHero,
    () => html`
      <header part="hero" class="mb-7 text-center">
        <p
          class="mb-2 text-[0.95rem] font-semibold tracking-[0.08em] text-dcr-hero-eyebrow uppercase">
          Dicty Stock Center
        </p>
        <h1
          class="mb-3 text-[2rem] leading-tight font-extrabold tracking-[-0.03em] text-dcr-hero-title sm:text-[2.65rem]">
          Explore the Catalog
        </h1>
        <p
          class="mx-auto max-w-[640px] text-[0.95rem] leading-[1.65] text-dcr-hero-subtitle">
          A rapidly growing central repository for
          <em>Dictyostelium discoideum</em> strains and those of related
          species, plasmids, commonly used food bacteria, and other materials
          such as antibodies.
        </p>
      </header>
    `,
  )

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

const renderEntityOption = (
  item: EntityNavItem,
  index: number,
  activeIndex: number,
  target: DcrTarget,
  callbacks: ViewCallbacks,
): TemplateResult => {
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
      <span class="pt-0.5">${ENTITY_BADGE_RENDERERS[item.entity]()}</span>
      <span class="min-w-0 flex-1">
        <span
          class="block text-[0.92rem] font-semibold break-words text-dcr-accent">
          ${item.descriptor}
        </span>
        <span class="mt-0.5 block text-[0.8rem] text-dcr-muted">
          ${item.subtitle}
        </span>
      </span>
    </a>
  `
}

const renderFooterOption = (
  item: CatalogFooterNavItem,
  index: number,
  isActive: boolean,
  target: DcrTarget,
  callbacks: ViewCallbacks,
): TemplateResult => {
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

const renderDropdownOption = (
  activeIndex: number,
  target: DcrTarget,
  callbacks: ViewCallbacks,
): ((index: number, item: NavItem) => TemplateResult) => {
  const renderItem = (index: number, item: NavItem): TemplateResult =>
    pipe(
      item,
      foldNavItem({
        entity: (entityItem) =>
          renderEntityOption(entityItem, index, activeIndex, target, callbacks),
        catalogFooter: (footerItem) =>
          renderFooterOption(
            footerItem,
            index,
            index === activeIndex,
            target,
            callbacks,
          ),
      }),
    )
  return renderItem
}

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

const renderErrorState = (model: ViewModel): TemplateResult => {
  const activeQuery = resolveActiveQuery(model)
  const fallbackItem: CatalogFooterNavItem = {
    kind: "catalogFooter",
    label: `Search “${activeQuery}” in Dicty Stock Center →`,
    href: resolveCatalogHref(model.urlConfig, activeQuery),
  }
  return html`
    <div>
      <div class="px-4 pt-3.5 pb-2 text-xs text-dcr-muted">
        ${pipe(
          model.state.errorMessage,
          OgetOrElse(constant("Live suggestions unavailable.")),
        )}
      </div>
      ${renderFooterOption(fallbackItem, 0, false, model.target, model.callbacks)}
    </div>
  `
}

const renderReadyState = (model: ViewModel): TemplateResult =>
  pipe(
    model.navItems,
    RAisNonEmpty,
    Bmatch(
      () => renderEmptyState(model),
      () => html`
        ${pipe(
          model.navItems,
          RAmapWithIndex(
            renderDropdownOption(
              model.state.activeIndex,
              model.target,
              model.callbacks,
            ),
          ),
        )}
      `,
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

const renderDropdownPanel = (
  model: ViewModel,
  visible: boolean,
): TemplateResult | typeof nothing =>
  whenTemplate(
    visible,
    () => html`
      <div
        id="dcr-results-listbox"
        part="dropdown"
        role="listbox"
        aria-label="Dicty Stock Center search suggestions"
        class="dcr-dropdown-surface absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-dcr-dropdown border border-dcr-border bg-dcr-surface">
        ${DROPDOWN_STATUS_RENDERERS[model.state.status](model)}
      </div>
    `,
  )

const renderBackdrop = (
  show: boolean,
  onBackdropClick: () => void,
): TemplateResult | typeof nothing =>
  whenTemplate(
    show,
    () => html`
      <div
        part="backdrop"
        aria-hidden="true"
        @click=${onBackdropClick}
        class="dcr-backdrop fixed inset-0 z-10 transition-opacity"></div>
    `,
  )

const renderClearButton = (
  hasInput: boolean,
  sizeClass: string,
  onClear: () => void,
): TemplateResult | typeof nothing =>
  whenTemplate(
    hasInput,
    () => html`
      <button
        type="button"
        part="clear"
        aria-label="clear search query"
        @click=${onClear}
        class="mr-1.5 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-dcr-muted transition-colors hover:bg-dcr-hover-bg hover:text-dcr-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dcr-accent ${sizeClass}">
        ${renderClearIcon()}
      </button>
    `,
  )

/**
 * Pure Lit template renderer for `<dcr-search-box>`.
 */
const renderSearchBoxView = (model: ViewModel): TemplateResult => {
  const { state, size, placeholder, minChars, callbacks } = model
  const tokens = resolveSizeTokens(size)
  const dropdownOpen = isDropdownVisible(state, minChars)
  const hasInput = isNonEmptyString(state.inputValue)
  const isLoading = state.status === "loading"
  const activeDescendant = pipe(
    state.activeIndex >= 0 && dropdownOpen,
    Bmatch(
      () => undefined,
      () => `dcr-option-${state.activeIndex}`,
    ),
  )

  return html`
    <div class="dcr-root relative mx-auto w-full">
      ${renderBackdrop(dropdownOpen && model.backdrop, callbacks.onBackdropClick)}
      ${renderHeroSection(model.showHero)}
      <div class="relative z-20">
        <form
          part="form"
          role="search"
          @submit=${callbacks.onSubmit}
          class="w-full">
          <label for="dcr-combobox-input" class="sr-only">
            Search Dicty Stock Center strains and plasmids
          </label>
          <div
            part="bar"
            class="dcr-bar-surface flex items-center rounded-dcr-bar border border-dcr-border bg-dcr-surface transition-all ${tokens.barClass}">
            <input
              id="dcr-combobox-input"
              part="input"
              type="search"
              autocomplete="off"
              spellcheck="false"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded=${toAriaBool(dropdownOpen)}
              aria-controls="dcr-results-listbox"
              aria-activedescendant=${ifDefined(activeDescendant)}
              .value=${state.inputValue}
              placeholder=${placeholder}
              @input=${callbacks.onInput}
              @focus=${callbacks.onFocus}
              @keydown=${callbacks.onKeyDown}
              class="min-w-0 flex-1 border-0 bg-transparent pl-1 text-dcr-ink outline-none placeholder:text-dcr-muted ${tokens.inputClass}" />
            ${renderClearButton(hasInput, tokens.clearClass, callbacks.onClear)}
            <button
              type="submit"
              part="submit"
              aria-label="submit search"
              class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-dcr-btn border border-dcr-accent-hover bg-dcr-accent text-dcr-accent-fg transition-colors hover:bg-dcr-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dcr-accent ${tokens.submitClass}">
              ${renderSubmitGlyph(isLoading)}
            </button>
          </div>
        </form>
        ${renderDropdownPanel(model, dropdownOpen)}
      </div>
    </div>
  `
}

export { renderSearchBoxView }
export type { ViewCallbacks, ViewModel }
