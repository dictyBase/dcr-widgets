import { match as Bmatch } from "fp-ts/boolean"
import { constant, flow, pipe } from "fp-ts/function"
import {
  bindTo as IdbindTo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import { getOrElse as OgetOrElse } from "fp-ts/Option"
import { lookup as RRlookup } from "fp-ts/ReadonlyRecord"
import { html, type TemplateResult } from "lit"

import { isNonEmptyString } from "../../shared/fp"
import { foldViews, wrapView, type TemplateNode } from "../../shared/lit"
import { isDropdownVisible } from "./state"
import type { DcrSize } from "./types"
import { renderDropdownPanel } from "./views/dropdown"
import {
  renderBackdrop,
  renderHeroSection,
  renderSearchForm,
} from "./views/search-bar"
import type {
  SearchBoxViewReady,
  SizeTokens,
  ViewCallbacks,
  ViewModel,
} from "./views/types"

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
  pipe(SIZE_TOKENS, RRlookup(size), OgetOrElse(constant(SIZE_TOKENS.lg)))

type SearchBoxViewSeed = Readonly<{ model: ViewModel }>
type SearchBoxViewWithTokens = SearchBoxViewSeed &
  Readonly<{ tokens: SizeTokens }>
type SearchBoxViewWithOpen = SearchBoxViewWithTokens &
  Readonly<{ dropdownOpen: boolean }>
type SearchBoxViewWithInput = SearchBoxViewWithOpen &
  Readonly<{ hasInput: boolean }>
type SearchBoxViewWithLoading = SearchBoxViewWithInput &
  Readonly<{ isLoading: boolean }>

const asRelativeLayer = (body: TemplateNode): TemplateResult => html`
  <div class="relative z-20">${body}</div>
`

const asRootContainer = (body: TemplateNode): TemplateResult => html`
  <div class="dcr-root relative mx-auto w-full">${body}</div>
`

const renderSearchContainer = pipe(
  [renderSearchForm, renderDropdownPanel],
  foldViews,
  wrapView(asRelativeLayer),
)

const renderSearchBoxTemplate: (ready: SearchBoxViewReady) => TemplateResult =
  pipe(
    [renderBackdrop, renderHeroSection, renderSearchContainer],
    foldViews,
    wrapView(asRootContainer),
  )

/**
 * Pure Lit template renderer for `<dcr-search-box>`.
 */
const renderSearchBoxView: (model: ViewModel) => TemplateResult = flow(
  IdbindTo("model"),
  Idlet("tokens", ({ model }: SearchBoxViewSeed) =>
    resolveSizeTokens(model.size),
  ),
  Idlet("dropdownOpen", ({ model }: SearchBoxViewWithTokens) =>
    isDropdownVisible(model.state, model.minChars),
  ),
  Idlet("hasInput", ({ model }: SearchBoxViewWithOpen) =>
    isNonEmptyString(model.state.inputValue),
  ),
  Idlet(
    "isLoading",
    ({ model }: SearchBoxViewWithInput) => model.state.status === "loading",
  ),
  Idlet(
    "activeDescendant",
    ({ model, dropdownOpen }: SearchBoxViewWithLoading) =>
      pipe(
        model.state.activeIndex >= 0 && dropdownOpen,
        Bmatch(
          () => undefined,
          () => `dcr-option-${model.state.activeIndex}`,
        ),
      ),
  ),
  Idmap(renderSearchBoxTemplate),
)

export { renderSearchBoxView }
export type { ViewCallbacks, ViewModel }
