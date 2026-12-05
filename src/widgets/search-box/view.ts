import { constant, pipe } from "fp-ts/function"
import { getOrElse as OgetOrElse } from "fp-ts/Option"
import { mapWithIndex as RAmapWithIndex } from "fp-ts/ReadonlyArray"
import { match as Bmatch } from "fp-ts/boolean"
import { size as Ssize, trim as Strim } from "fp-ts/string"
import { html, nothing, type TemplateResult } from "lit"
import { ifDefined } from "lit/directives/if-defined.js"

import {
  match,
  matchCase,
  matchConst,
  matchDefault,
  minStringLength,
  stringEq,
} from "../../shared/fp"
import { type DcrUrlConfig, resolveCatalogHref } from "../../shared/url"
import { isDropdownVisible } from "./state"
import type {
  CatalogFooterNavItem,
  DcrSize,
  DcrTarget,
  EntityNavItem,
  NavItem,
  SearchBoxState,
  StockEntityKind,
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

const LG_SIZE_TOKENS: SizeTokens = {
  barClass: "h-[70px] px-4",
  inputClass: "text-[1.15rem] sm:text-[1.25rem]",
  submitClass: "h-11 w-11",
  clearClass: "h-8 w-8",
}

const MD_SIZE_TOKENS: SizeTokens = {
  barClass: "h-12 px-3.5",
  inputClass: "text-base",
  submitClass: "h-9 w-9",
  clearClass: "h-7 w-7",
}

const SM_SIZE_TOKENS: SizeTokens = {
  barClass: "h-[38px] px-2.5",
  inputClass: "text-sm",
  submitClass: "h-7 w-7",
  clearClass: "h-6 w-6",
}

const getSizeTokens: (size: DcrSize) => SizeTokens = match<DcrSize, SizeTokens>(
  LG_SIZE_TOKENS,
  [
    matchConst(stringEq("sm"), SM_SIZE_TOKENS),
    matchConst(stringEq("md"), MD_SIZE_TOKENS),
    matchConst(stringEq("lg"), LG_SIZE_TOKENS),
  ],
)

const toAriaBool = (flag: boolean): "true" | "false" =>
  pipe(
    flag,
    Bmatch(
      () => "false" as const,
      () => "true" as const,
    ),
  )

const toRelAttr = (target: DcrTarget): string | typeof nothing =>
  pipe(
    target === "_blank",
    Bmatch<string | typeof nothing>(
      () => nothing,
      () => "noopener noreferrer",
    ),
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
  pipe(
    showHero,
    Bmatch<TemplateResult | typeof nothing>(
      () => nothing,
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
    ),
  )

const renderEntityBadge = (kind: StockEntityKind): TemplateResult =>
  pipe(
    kind === "STRAIN",
    Bmatch(
      () => html`
        <span
          part="badge-plasmid"
          class="inline-flex shrink-0 items-center rounded border border-dcr-plasmid-border bg-dcr-plasmid-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-plasmid-fg uppercase">
          plasmid
        </span>
      `,
      () => html`
        <span
          part="badge-strain"
          class="inline-flex shrink-0 items-center rounded border border-dcr-strain-border bg-dcr-strain-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-strain-fg uppercase">
          strain
        </span>
      `,
    ),
  )

const getActiveRowClasses = (isActive: boolean): string =>
  pipe(
    isActive,
    Bmatch(
      () => "bg-transparent hover:bg-dcr-hover-bg",
      () => "dcr-row-active bg-dcr-active-bg hover:bg-dcr-active-bg",
    ),
  )

const getFooterRowClasses = (isActive: boolean): string =>
  pipe(
    isActive,
    Bmatch(
      () => "bg-dcr-strip text-dcr-accent",
      () => "dcr-row-active bg-dcr-active-bg text-dcr-accent-hover",
    ),
  )

const getDividerClasses = (showTopDivider: boolean): string =>
  pipe(
    showTopDivider,
    Bmatch(
      () => "border-t border-dcr-border/70",
      () => "border-t-2 border-dcr-border",
    ),
  )

const renderEntityOption = (
  item: EntityNavItem,
  index: number,
  activeIndex: number,
  target: DcrTarget,
  callbacks: ViewCallbacks,
): TemplateResult => {
  const isActive = index === activeIndex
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
      class="flex items-start gap-3 px-4 py-3 no-underline transition-colors first:border-t-0 ${getDividerClasses(item.showTopDivider)} ${getActiveRowClasses(isActive)}">
      <span class="pt-0.5">${renderEntityBadge(item.entity)}</span>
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
  label: string,
  href: string,
  index: number,
  isActive: boolean,
  target: DcrTarget,
  onClick: (event: MouseEvent) => void,
  onHover: () => void,
): TemplateResult => html`
  <a
    id="dcr-option-${index}"
    part="footer-link"
    role="option"
    aria-selected=${toAriaBool(isActive)}
    href=${href}
    target=${target}
    rel=${toRelAttr(target)}
    @mouseenter=${onHover}
    @click=${onClick}
    class="block border-t border-dcr-border px-4 py-3 text-[0.84rem] font-semibold no-underline transition-colors hover:bg-dcr-hover-bg hover:underline ${getFooterRowClasses(isActive)}">
    ${label}
  </a>
`

const renderDropdownOption = (
  activeIndex: number,
  target: DcrTarget,
  callbacks: ViewCallbacks,
): ((index: number, item: NavItem) => TemplateResult) => {
  const renderItem = (index: number, item: NavItem): TemplateResult =>
    pipe(
      item.kind === "entity",
      Bmatch(
        () => {
          const footerItem = item as CatalogFooterNavItem
          return renderFooterOption(
            footerItem.label,
            footerItem.href,
            index,
            index === activeIndex,
            target,
            callbacks.onItemClick(footerItem),
            callbacks.onItemHover(index),
          )
        },
        () =>
          renderEntityOption(
            item as EntityNavItem,
            index,
            activeIndex,
            target,
            callbacks,
          ),
      ),
    )
  return renderItem
}

const renderDropdownContent = (model: ViewModel): TemplateResult => {
  const { state, navItems, urlConfig, target, callbacks } = model
  const activeQuery = pipe(
    state.searchTerm,
    minStringLength(model.minChars),
    Bmatch(
      () => Strim(state.inputValue),
      () => state.searchTerm,
    ),
  )
  const fallbackHref = resolveCatalogHref(urlConfig, activeQuery)
  const emptyFallback = html`
    <div class="px-4 py-6 text-center text-sm text-dcr-muted">
      No strains or plasmids found for “${activeQuery}”
    </div>
  `

  return pipe(
    state.status,
    match<SearchBoxState["status"], TemplateResult>(emptyFallback, [
      matchConst(
        stringEq("loading"),
        html`
          <div
            role="status"
            class="px-4 py-6 text-center text-sm text-dcr-muted">
            Searching Dicty Stock Center…
          </div>
        `,
      ),
      matchCase(
        stringEq("error"),
        () => html`
          <div>
            <div class="px-4 pt-3.5 pb-2 text-xs text-dcr-muted">
              ${pipe(
                state.errorMessage,
                OgetOrElse(constant("Live suggestions unavailable.")),
              )}
            </div>
            ${renderFooterOption(
              `Search “${activeQuery}” in Dicty Stock Center →`,
              fallbackHref,
              0,
              false,
              target,
              callbacks.onItemClick({
                kind: "catalogFooter",
                label: `Search “${activeQuery}” in Dicty Stock Center →`,
                href: fallbackHref,
              }),
              callbacks.onItemHover(0),
            )}
          </div>
        `,
      ),
      matchCase(
        () => state.status === "ready" && navItems.length > 0,
        () => html`
          ${RAmapWithIndex(
            renderDropdownOption(state.activeIndex, target, callbacks),
          )(navItems)}
        `,
      ),
      matchDefault(constant(emptyFallback)),
    ]),
  )
}

const renderDropdownPanel = (
  model: ViewModel,
  visible: boolean,
): TemplateResult | typeof nothing =>
  pipe(
    visible,
    Bmatch<TemplateResult | typeof nothing>(
      () => nothing,
      () => html`
        <div
          id="dcr-results-listbox"
          part="dropdown"
          role="listbox"
          aria-label="Dicty Stock Center search suggestions"
          class="dcr-dropdown-surface absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-dcr-dropdown border border-dcr-border bg-dcr-surface">
          ${renderDropdownContent(model)}
        </div>
      `,
    ),
  )

const renderBackdrop = (
  show: boolean,
  onBackdropClick: () => void,
): TemplateResult | typeof nothing =>
  pipe(
    show,
    Bmatch<TemplateResult | typeof nothing>(
      () => nothing,
      () => html`
        <div
          part="backdrop"
          aria-hidden="true"
          @click=${onBackdropClick}
          class="dcr-backdrop fixed inset-0 z-10 transition-opacity"></div>
      `,
    ),
  )

const renderClearButton = (
  hasInput: boolean,
  sizeClass: string,
  onClear: () => void,
): TemplateResult | typeof nothing =>
  pipe(
    hasInput,
    Bmatch<TemplateResult | typeof nothing>(
      () => nothing,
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
    ),
  )

/**
 * Pure Lit template renderer for `<dcr-search-box>`.
 */
const renderSearchBoxView = (model: ViewModel): TemplateResult => {
  const { state, size, placeholder, minChars, callbacks } = model
  const tokens = getSizeTokens(size)
  const dropdownOpen = isDropdownVisible(state, minChars)
  const hasInput = pipe(state.inputValue, Ssize) > 0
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
