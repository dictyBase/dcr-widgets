import { pipe } from "fp-ts/function"
import { html, type TemplateResult } from "lit"
import { ifDefined } from "lit/directives/if-defined.js"

import {
  foldViews,
  guardView,
  toAriaBool,
  wrapViewWith,
  type TemplateNode,
  type TemplateView,
} from "../../../shared/lit"
import { renderClearIcon, renderSubmitGlyph } from "./icons"
import type { SearchBoxViewReady } from "./types"

const renderBackdropView: TemplateView<SearchBoxViewReady> = ({
  model,
}) => html`
  <div
    part="backdrop"
    aria-hidden="true"
    @click=${model.callbacks.onBackdropClick}
    class="dcr-backdrop fixed inset-0 z-10 transition-opacity"></div>
`

const renderBackdrop: TemplateView<SearchBoxViewReady> = pipe(
  renderBackdropView,
  guardView(
    ({ dropdownOpen, model }: SearchBoxViewReady) =>
      dropdownOpen && model.backdrop,
  ),
)

const renderHeroHeader: TemplateView<SearchBoxViewReady> = () => html`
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
      <em>Dictyostelium discoideum</em> strains and those of related species,
      plasmids, commonly used food bacteria, and other materials such as
      antibodies.
    </p>
  </header>
`

const renderHeroSection: TemplateView<SearchBoxViewReady> = pipe(
  renderHeroHeader,
  guardView(({ model }: SearchBoxViewReady) => model.showHero),
)

const renderScreenReaderLabel: TemplateView<SearchBoxViewReady> = () => html`
  <label for="dcr-combobox-input" class="sr-only">
    Search Dicty Stock Center strains and plasmids
  </label>
`

const renderComboboxInput: TemplateView<SearchBoxViewReady> = ({
  model,
  tokens,
  dropdownOpen,
  activeDescendant,
}) => html`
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
    .value=${model.state.inputValue}
    placeholder=${model.placeholder}
    @input=${model.callbacks.onInput}
    @focus=${model.callbacks.onFocus}
    @keydown=${model.callbacks.onKeyDown}
    class="min-w-0 flex-1 border-0 bg-transparent pl-1 text-dcr-ink outline-none placeholder:text-dcr-muted ${tokens.inputClass}" />
`

const renderClearButtonView: TemplateView<SearchBoxViewReady> = ({
  model,
  tokens,
}) => html`
  <button
    type="button"
    part="clear"
    aria-label="clear search query"
    @click=${model.callbacks.onClear}
    class="mr-1.5 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-dcr-muted transition-colors hover:bg-dcr-hover-bg hover:text-dcr-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dcr-accent ${tokens.clearClass}">
    ${renderClearIcon()}
  </button>
`

const renderClearButton: TemplateView<SearchBoxViewReady> = pipe(
  renderClearButtonView,
  guardView(({ hasInput }: SearchBoxViewReady) => hasInput),
)

const renderSubmitButton: TemplateView<SearchBoxViewReady> = ({
  tokens,
  isLoading,
}) => html`
  <button
    type="submit"
    part="submit"
    aria-label="submit search"
    class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-dcr-btn border border-dcr-accent-hover bg-dcr-accent text-dcr-accent-fg transition-colors hover:bg-dcr-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dcr-accent ${tokens.submitClass}">
    ${renderSubmitGlyph(isLoading)}
  </button>
`

const asSearchBar = (
  { tokens }: SearchBoxViewReady,
  body: TemplateNode,
): TemplateResult => html`
  <div
    part="bar"
    class="dcr-bar-surface flex items-center rounded-dcr-bar border border-dcr-border bg-dcr-surface transition-all ${tokens.barClass}">
    ${body}
  </div>
`

const asSearchForm = (
  { model }: SearchBoxViewReady,
  body: TemplateNode,
): TemplateResult => html`
  <form
    part="form"
    role="search"
    @submit=${model.callbacks.onSubmit}
    class="w-full">
    ${body}
  </form>
`

const renderSearchBar = pipe(
  [renderComboboxInput, renderClearButton, renderSubmitButton],
  foldViews,
  wrapViewWith(asSearchBar),
)

const renderSearchForm = pipe(
  [renderScreenReaderLabel, renderSearchBar],
  foldViews,
  wrapViewWith(asSearchForm),
)

export { renderBackdrop, renderHeroSection, renderSearchForm }
