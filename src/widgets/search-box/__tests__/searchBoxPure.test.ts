import { isLeft as EisLeft, right as Eright } from "fp-ts/Either"
import { pipe } from "fp-ts/function"
import { describe, expect, test } from "vitest"

import {
  buildNavItems,
  decodeSuggestionsPayload,
  formatFieldLabel,
} from "../graphql"
import {
  applyClearInput,
  applyDebounceStart,
  applyFocusInput,
  applyInputChange,
  applySuggestionsLoaded,
  INITIAL_SEARCH_STATE,
  isDropdownVisible,
  stepKeyDown,
} from "../state"
import type { NavItem, StockSuggestion } from "../types"

const URL_CONFIG = {
  stockcenterUrl: "https://dictybase.org/stockcenter",
  strainUrlTemplate: "",
  plasmidUrlTemplate: "",
  catalogUrlTemplate: "",
}

describe("search-box/graphql", () => {
  test("decodeSuggestionsPayload filters malformed entries while preserving valid items", () => {
    const raw = {
      data: {
        listStockSuggestions: {
          suggestions: [
            {
              id: "DBS0236922",
              entity: "STRAIN",
              field: "GENOTYPE",
              display_text: "sadA-",
            },
            { id: "BAD1", entity: "UNKNOWN", display_text: "skip me" },
            { id: "DBP0000123", entity: "PLASMID", display_text: "pSadA" },
          ],
        },
      },
    }
    const decoded = decodeSuggestionsPayload(raw)
    expect(decoded).toEqual(
      Eright<never, ReadonlyArray<StockSuggestion>>([
        {
          id: "DBS0236922",
          entity: "STRAIN",
          field: "GENOTYPE",
          displayText: "sadA-",
        },
        {
          id: "DBP0000123",
          entity: "PLASMID",
          field: "",
          displayText: "pSadA",
        },
      ]),
    )
  })

  test("decodeSuggestionsPayload returns DecodeError when suggestions array is missing", () => {
    const decoded = decodeSuggestionsPayload({
      data: { listStockSuggestions: {} },
    })
    expect(EisLeft(decoded) && decoded.left.type).toBe("DecodeError")
  })

  test("buildNavItems groups strains before plasmids with a single divider and catalog footer", () => {
    const items = buildNavItems({
      suggestions: [
        {
          id: "DBP1",
          entity: "PLASMID",
          field: "PLASMID_NAME",
          displayText: "p1",
        },
        {
          id: "DBS1",
          entity: "STRAIN",
          field: "GENOTYPE",
          displayText: "s1",
        },
      ],
      searchTerm: "sadA",
      urlConfig: URL_CONFIG,
    })
    expect(items).toHaveLength(3)
    expect(items.at(0)?.kind).toBe("entity")
    expect(items.at(1)).toMatchObject({
      kind: "entity",
      entity: "PLASMID",
      showTopDivider: true,
    })
    expect(items.at(2)).toMatchObject({
      kind: "catalogFooter",
      href: "https://dictybase.org/stockcenter/catalog?q=sadA",
    })
    expect(formatFieldLabel("PLASMID_NAME")).toBe("Plasmid name")
  })
})

describe("search-box/state", () => {
  test("state reducers transition cleanly across input, debounce, load, focus, and clear", () => {
    const belowMin = pipe(INITIAL_SEARCH_STATE, applyInputChange(3, "sa"))
    expect(belowMin.isOpen).toBe(false)
    expect(isDropdownVisible(belowMin, 3)).toBe(false)

    const loaded = pipe(
      INITIAL_SEARCH_STATE,
      applyInputChange(3, "sadA"),
      applyDebounceStart("sadA"),
      applySuggestionsLoaded([
        { id: "DBS1", entity: "STRAIN", field: "GENOTYPE", displayText: "s1" },
      ]),
    )
    expect(loaded.status).toBe("ready")
    expect(isDropdownVisible(loaded, 3)).toBe(true)

    const refocused = pipe(
      loaded,
      applyClearInput,
      applyFocusInput(3),
    )
    expect(refocused.isOpen).toBe(false)
  })

  test("stepKeyDown handles IME guard, ArrowDown/Up bounds, Enter select, Enter submit, and Escape", () => {
    const navItems: ReadonlyArray<NavItem> = [
      {
        kind: "entity",
        entity: "STRAIN",
        id: "DBS1",
        descriptor: "s1",
        subtitle: "DBS1",
        href: "/strains/DBS1",
        showTopDivider: false,
      },
      {
        kind: "catalogFooter",
        label: "See all",
        href: "/catalog?q=sadA",
      },
    ]
    const openState = pipe(
      INITIAL_SEARCH_STATE,
      applyInputChange(3, "sadA"),
      applyDebounceStart("sadA"),
      applySuggestionsLoaded([]),
    )

    const ime = stepKeyDown({
      state: openState,
      navItems,
      key: "Enter",
      isComposing: true,
      keyCode: 13,
      minChars: 3,
    })
    expect(ime.preventDefault).toBe(true)
    expect(ime.action.kind).toBe("none")

    const down0 = stepKeyDown({
      state: openState,
      navItems,
      key: "ArrowDown",
      isComposing: false,
      keyCode: 40,
      minChars: 3,
    })
    expect(down0.state.activeIndex).toBe(0)

    const down1 = stepKeyDown({
      state: down0.state,
      navItems,
      key: "ArrowDown",
      isComposing: false,
      keyCode: 40,
      minChars: 3,
    })
    expect(down1.state.activeIndex).toBe(1)

    const downClamped = stepKeyDown({
      state: down1.state,
      navItems,
      key: "ArrowDown",
      isComposing: false,
      keyCode: 40,
      minChars: 3,
    })
    expect(downClamped.state.activeIndex).toBe(1)

    const upTo0 = stepKeyDown({
      state: down1.state,
      navItems,
      key: "ArrowUp",
      isComposing: false,
      keyCode: 38,
      minChars: 3,
    })
    expect(upTo0.state.activeIndex).toBe(0)

    const upToNone = stepKeyDown({
      state: upTo0.state,
      navItems,
      key: "ArrowUp",
      isComposing: false,
      keyCode: 38,
      minChars: 3,
    })
    expect(upToNone.state.activeIndex).toBe(-1)

    const upClamped = stepKeyDown({
      state: upToNone.state,
      navItems,
      key: "ArrowUp",
      isComposing: false,
      keyCode: 38,
      minChars: 3,
    })
    expect(upClamped.state.activeIndex).toBe(-1)

    const escaped = stepKeyDown({
      state: down0.state,
      navItems,
      key: "Escape",
      isComposing: false,
      keyCode: 27,
      minChars: 3,
    })
    expect(escaped.state.isOpen).toBe(false)
    expect(escaped.state.activeIndex).toBe(-1)
    expect(escaped.action.kind).toBe("none")

    const enterSelect = stepKeyDown({
      state: down0.state,
      navItems,
      key: "Enter",
      isComposing: false,
      keyCode: 13,
      minChars: 3,
    })
    expect(enterSelect.action).toEqual({ kind: "select", item: navItems[0] })
    expect(enterSelect.state.isOpen).toBe(false)

    const enterSubmit = stepKeyDown({
      state: openState,
      navItems: [],
      key: "Enter",
      isComposing: false,
      keyCode: 13,
      minChars: 3,
    })
    expect(enterSubmit.action).toEqual({ kind: "submit", query: "sadA" })
  })
})
