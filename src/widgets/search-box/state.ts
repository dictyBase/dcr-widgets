import { pipe } from "fp-ts/function"
import {
  getOrElse as OgetOrElse,
  map as Omap,
  none as Onone,
  some as Osome,
} from "fp-ts/Option"
import { lookup as RAlookup } from "fp-ts/ReadonlyArray"
import { match as Bmatch } from "fp-ts/boolean"
import { trim as Strim } from "fp-ts/string"

import {
  match,
  matchCase,
  matchDefault,
  minStringLength,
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

const applyInputChange = (
  minChars: number,
  nextValue: string,
): ((state: SearchBoxState) => SearchBoxState) => {
  const meetsMin = pipe(nextValue, Strim, minStringLength(minChars))
  const update = (state: SearchBoxState): SearchBoxState =>
    pipe(
      meetsMin,
      Bmatch(
        () =>
          pipe(
            state,
            inputValueLens.set(nextValue),
            searchTermLens.set(""),
            isOpenLens.set(false),
            activeIndexLens.set(-1),
            statusLens.set("idle"),
            suggestionsLens.set([]),
            errorMessageLens.set(Onone),
          ),
        () =>
          pipe(
            state,
            inputValueLens.set(nextValue),
            isOpenLens.set(true),
            activeIndexLens.set(-1),
          ),
      ),
    )
  return update
}

const applyClearInput = (state: SearchBoxState): SearchBoxState =>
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

const applyFocusInput = (
  minChars: number,
): ((state: SearchBoxState) => SearchBoxState) => {
  const update = (state: SearchBoxState): SearchBoxState =>
    pipe(
      state.searchTerm,
      minStringLength(minChars),
      Bmatch(
        () => state,
        () => pipe(state, isOpenLens.set(true), activeIndexLens.set(-1)),
      ),
    )
  return update
}

const applyCloseDropdown = (state: SearchBoxState): SearchBoxState =>
  pipe(state, isOpenLens.set(false), activeIndexLens.set(-1))

const applyDebounceStart = (
  searchTerm: string,
): ((state: SearchBoxState) => SearchBoxState) => {
  const update = (state: SearchBoxState): SearchBoxState =>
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
): ((state: SearchBoxState) => SearchBoxState) => {
  const update = (state: SearchBoxState): SearchBoxState =>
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
): ((state: SearchBoxState) => SearchBoxState) => {
  const update = (state: SearchBoxState): SearchBoxState =>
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

/**
 * Pure keyboard navigation and IME-safe submit reducer for `<dcr-search-box>`.
 */
const stepKeyDown = (input: KeyStepInput): KeyStepOutcome => {
  const hasItems = input.navItems.length > 0
  const trimmedQuery = Strim(input.state.inputValue)
  const hasSubmittableQuery = pipe(trimmedQuery, minStringLength(input.minChars))
  const activeNavItem = pipe(input.navItems, RAlookup(input.state.activeIndex))

  return pipe(
    input,
    match<KeyStepInput, KeyStepOutcome>(noAction(input.state, false), [
      matchCase(
        (ctx) =>
          ctx.key === "Enter" && (ctx.isComposing || ctx.keyCode === 229),
        (ctx) => noAction(ctx.state, true),
      ),
      matchCase(
        (ctx) => ctx.key === "Escape",
        (ctx) => noAction(applyCloseDropdown(ctx.state), false),
      ),
      matchCase(
        (ctx) => !ctx.state.isOpen && ctx.key === "ArrowDown" && hasItems,
        (ctx) =>
          noAction(
            pipe(ctx.state, isOpenLens.set(true), activeIndexLens.set(0)),
            true,
          ),
      ),
      matchCase(
        (ctx) => ctx.state.isOpen && ctx.key === "ArrowDown" && hasItems,
        (ctx) =>
          noAction(
            pipe(
              ctx.state,
              activeIndexLens.set(
                Math.min(ctx.state.activeIndex + 1, ctx.navItems.length - 1),
              ),
            ),
            true,
          ),
      ),
      matchCase(
        (ctx) => ctx.state.isOpen && ctx.key === "ArrowUp" && hasItems,
        (ctx) =>
          noAction(
            pipe(
              ctx.state,
              activeIndexLens.set(Math.max(ctx.state.activeIndex - 1, -1)),
            ),
            true,
          ),
      ),
      matchCase(
        (ctx) =>
          ctx.state.isOpen && ctx.key === "Enter" && ctx.state.activeIndex >= 0,
        (ctx) =>
          pipe(
            activeNavItem,
            Omap((item): KeyStepOutcome => {
              const outcome: KeyStepOutcome = {
                state: applyCloseDropdown(ctx.state),
                preventDefault: true,
                action: { kind: "select", item },
              }
              return outcome
            }),
            OgetOrElse(() => noAction(ctx.state, true)),
          ),
      ),
      matchCase(
        (ctx) => ctx.key === "Enter" && hasSubmittableQuery,
        (ctx): KeyStepOutcome => {
          const outcome: KeyStepOutcome = {
            state: applyCloseDropdown(ctx.state),
            preventDefault: true,
            action: { kind: "submit", query: trimmedQuery },
          }
          return outcome
        },
      ),
      matchDefault((ctx) => noAction(ctx.state, false)),
    ]),
  )
}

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
