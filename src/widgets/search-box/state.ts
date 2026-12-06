import { match as Bmatch } from "fp-ts/boolean"
import type { Endomorphism } from "fp-ts/Endomorphism"
import { pipe } from "fp-ts/function"
import {
  getOrElse as OgetOrElse,
  map as Omap,
  none as Onone,
  some as Osome,
} from "fp-ts/Option"
import {
  and as Pand,
  contramap as Pcontramap,
  not as Pnot,
  type Predicate,
} from "fp-ts/Predicate"
import {
  isNonEmpty as RAisNonEmpty,
  lookup as RAlookup,
} from "fp-ts/ReadonlyArray"
import { trim as Strim } from "fp-ts/string"

import {
  match,
  matchCase,
  matchDefault,
  minStringLength,
  whenEndomorphism,
} from "../../shared/fp"
import {
  activeIndexLens,
  errorMessageLens,
  inputValueLens,
  isOpenLens,
  searchTermLens,
  statusLens,
  suggestionsLens,
} from "./optics"
import type {
  KeyStepOutcome,
  NavItem,
  SearchBoxState,
  StockSuggestion,
} from "./types"

const INITIAL_SEARCH_STATE: SearchBoxState = {
  inputValue: "",
  searchTerm: "",
  isOpen: false,
  activeIndex: -1,
  status: "idle",
  suggestions: [],
  errorMessage: Onone,
}

const applyClearInput: Endomorphism<SearchBoxState> = (state) =>
  pipe(
    state,
    inputValueLens.set(""),
    searchTermLens.set(""),
    isOpenLens.set(false),
    activeIndexLens.set(-1),
    statusLens.set("idle"),
    suggestionsLens.set([]),
    errorMessageLens.set(Onone),
  )

const applyCloseDropdown: Endomorphism<SearchBoxState> = (state) =>
  pipe(state, isOpenLens.set(false), activeIndexLens.set(-1))

const applyInputChange = (
  minChars: number,
  nextValue: string,
): Endomorphism<SearchBoxState> => {
  const meetsMin = pipe(nextValue, Strim, minStringLength(minChars))
  const resetBelowMin: Endomorphism<SearchBoxState> = (state) =>
    pipe(state, applyClearInput, inputValueLens.set(nextValue))
  const openWithInput: Endomorphism<SearchBoxState> = (state) =>
    pipe(
      state,
      inputValueLens.set(nextValue),
      isOpenLens.set(true),
      activeIndexLens.set(-1),
    )
  return pipe(
    meetsMin,
    Bmatch(
      () => resetBelowMin,
      () => openWithInput,
    ),
  )
}

const applyFocusInput = (minChars: number): Endomorphism<SearchBoxState> => {
  const hasActiveQuery: Predicate<SearchBoxState> = pipe(
    minStringLength(minChars),
    Pcontramap((state: SearchBoxState) => state.searchTerm),
  )
  const openDropdown: Endomorphism<SearchBoxState> = (state) =>
    pipe(state, isOpenLens.set(true), activeIndexLens.set(-1))
  return pipe(openDropdown, whenEndomorphism(hasActiveQuery))
}

const applyDebounceStart = (
  searchTerm: string,
): Endomorphism<SearchBoxState> => {
  const update: Endomorphism<SearchBoxState> = (state) =>
    pipe(
      state,
      searchTermLens.set(searchTerm),
      isOpenLens.set(true),
      statusLens.set("loading"),
      errorMessageLens.set(Onone),
    )
  return update
}

const applySuggestionsLoaded = (
  suggestions: ReadonlyArray<StockSuggestion>,
): Endomorphism<SearchBoxState> => {
  const update: Endomorphism<SearchBoxState> = (state) =>
    pipe(
      state,
      statusLens.set("ready"),
      suggestionsLens.set(suggestions),
      activeIndexLens.set(-1),
      errorMessageLens.set(Onone),
    )
  return update
}

const applySuggestionsError = (
  message: string,
): Endomorphism<SearchBoxState> => {
  const update: Endomorphism<SearchBoxState> = (state) =>
    pipe(
      state,
      statusLens.set("error"),
      suggestionsLens.set([]),
      activeIndexLens.set(-1),
      errorMessageLens.set(Osome(message)),
    )
  return update
}

type KeyStepInput = Readonly<{
  state: SearchBoxState
  navItems: ReadonlyArray<NavItem>
  key: string
  isComposing: boolean
  keyCode: number
  minChars: number
}>

const noAction = (
  state: SearchBoxState,
  preventDefault: boolean,
): KeyStepOutcome => {
  const outcome: KeyStepOutcome = {
    state,
    preventDefault,
    action: { kind: "none" },
  }
  return outcome
}

const hasKey = (expected: string): Predicate<KeyStepInput> => {
  const matches: Predicate<KeyStepInput> = (ctx) => ctx.key === expected
  return matches
}

const isDropdownOpen: Predicate<KeyStepInput> = (ctx) => ctx.state.isOpen

const hasNavItems: Predicate<KeyStepInput> = (ctx) => RAisNonEmpty(ctx.navItems)

const isComposingKey: Predicate<KeyStepInput> = (ctx) =>
  ctx.isComposing || ctx.keyCode === 229

const hasActiveOption: Predicate<KeyStepInput> = (ctx) =>
  ctx.state.activeIndex >= 0

const hasSubmittableQuery: Predicate<KeyStepInput> = (ctx) =>
  pipe(ctx.state.inputValue, Strim, minStringLength(ctx.minChars))

const isImeEnter = pipe(hasKey("Enter"), Pand(isComposingKey))
const isEscape = hasKey("Escape")
const isArrowDownClosed = pipe(
  Pnot(isDropdownOpen),
  Pand(hasKey("ArrowDown")),
  Pand(hasNavItems),
)
const isArrowDownOpen = pipe(
  isDropdownOpen,
  Pand(hasKey("ArrowDown")),
  Pand(hasNavItems),
)
const isArrowUpOpen = pipe(
  isDropdownOpen,
  Pand(hasKey("ArrowUp")),
  Pand(hasNavItems),
)
const isEnterOnActiveOption = pipe(
  isDropdownOpen,
  Pand(hasKey("Enter")),
  Pand(hasActiveOption),
)
const isEnterSubmit = pipe(hasKey("Enter"), Pand(hasSubmittableQuery))

const selectActiveOption = (ctx: KeyStepInput): KeyStepOutcome =>
  pipe(
    ctx.navItems,
    RAlookup(ctx.state.activeIndex),
    Omap((item): KeyStepOutcome => {
      const outcome: KeyStepOutcome = {
        state: applyCloseDropdown(ctx.state),
        preventDefault: true,
        action: { kind: "select", item },
      }
      return outcome
    }),
    OgetOrElse(() => noAction(ctx.state, true)),
  )

const submitCurrentQuery = (ctx: KeyStepInput): KeyStepOutcome => {
  const outcome: KeyStepOutcome = {
    state: applyCloseDropdown(ctx.state),
    preventDefault: true,
    action: { kind: "submit", query: Strim(ctx.state.inputValue) },
  }
  return outcome
}

const openAtFirstOption = (ctx: KeyStepInput): KeyStepOutcome =>
  noAction(pipe(ctx.state, isOpenLens.set(true), activeIndexLens.set(0)), true)

const moveSelectionDown = (ctx: KeyStepInput): KeyStepOutcome =>
  noAction(
    pipe(
      ctx.state,
      activeIndexLens.set(
        Math.min(ctx.state.activeIndex + 1, ctx.navItems.length - 1),
      ),
    ),
    true,
  )

const moveSelectionUp = (ctx: KeyStepInput): KeyStepOutcome =>
  noAction(
    pipe(
      ctx.state,
      activeIndexLens.set(Math.max(ctx.state.activeIndex - 1, -1)),
    ),
    true,
  )

/**
 * Pure keyboard navigation and IME-safe submit reducer for `<dcr-search-box>`.
 */
const stepKeyDown = (input: KeyStepInput): KeyStepOutcome =>
  pipe(
    input,
    match<KeyStepInput, KeyStepOutcome>(noAction(input.state, false), [
      matchCase(isImeEnter, (ctx) => noAction(ctx.state, true)),
      matchCase(isEscape, (ctx) =>
        noAction(applyCloseDropdown(ctx.state), false),
      ),
      matchCase(isArrowDownClosed, openAtFirstOption),
      matchCase(isArrowDownOpen, moveSelectionDown),
      matchCase(isArrowUpOpen, moveSelectionUp),
      matchCase(isEnterOnActiveOption, selectActiveOption),
      matchCase(isEnterSubmit, submitCurrentQuery),
      matchDefault((ctx) => noAction(ctx.state, false)),
    ]),
  )

const isDropdownVisible = (state: SearchBoxState, minChars: number): boolean =>
  state.isOpen &&
  pipe(state.inputValue, Strim, minStringLength(minChars)) &&
  state.status !== "idle"

export {
  INITIAL_SEARCH_STATE,
  applyClearInput,
  applyCloseDropdown,
  applyDebounceStart,
  applyFocusInput,
  applyInputChange,
  applySuggestionsError,
  applySuggestionsLoaded,
  isDropdownVisible,
  stepKeyDown,
}
export type { KeyStepInput }
