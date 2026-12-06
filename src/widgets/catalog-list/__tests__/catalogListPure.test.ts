import { isLeft as EisLeft, match as Ematch } from "fp-ts/Either"
import { pipe } from "fp-ts/function"
import { isNone, isSome } from "fp-ts/Option"
import { describe, expect, test } from "vitest"

import {
  decodeBrowseListPayload,
  decodeSearchStocksPayload,
  formatCatalogFieldLabel,
} from "../graphql"
import {
  applyEntityChange,
  applyGroupChange,
  applyMoreLoaded,
  applyPageLoaded,
  getGroupOptionsForEntity,
  hasMorePages,
  hydrateStateFromUrlParams,
  INITIAL_CATALOG_STATE,
  normalizeEntityFilter,
  normalizeGroupForEntity,
  normalizeViewMode,
} from "../state"

const URL_CONFIG = {
  stockcenterUrl: "https://dictybase.org/stockcenter",
  strainUrlTemplate: "",
  plasmidUrlTemplate: "",
  catalogUrlTemplate: "",
}

describe("catalog-list/state", () => {
  test("normalizes entity, group, and view values safely with fallbacks", () => {
    expect(normalizeEntityFilter("strain")).toBe("strain")
    expect(normalizeEntityFilter("bogus")).toBe("all")
    expect(normalizeViewMode("table")).toBe("table")
    expect(normalizeViewMode("grid")).toBe("list")
    expect(normalizeGroupForEntity("strain", "gwdi")).toBe("gwdi")
    expect(normalizeGroupForEntity("strain", "goldenbraid")).toBe("all")
    expect(normalizeGroupForEntity("plasmid", "goldenbraid")).toBe(
      "goldenbraid",
    )
    expect(normalizeGroupForEntity("all", "gwdi")).toBe("all")
    expect(getGroupOptionsForEntity("all")).toHaveLength(0)
    expect(getGroupOptionsForEntity("strain")).toHaveLength(4)
    expect(getGroupOptionsForEntity("plasmid")).toHaveLength(3)
  })

  test("hydrateStateFromUrlParams composes entity, group, stock, and query in order", () => {
    const params = new URLSearchParams(
      "entity=strain&group=gwdi&in_stock=true&q=sadA",
    )
    const hydrated = pipe(
      INITIAL_CATALOG_STATE,
      hydrateStateFromUrlParams(params),
    )
    expect(hydrated.entity).toBe("strain")
    expect(hydrated.group).toBe("gwdi")
    expect(hydrated.onlyInStock).toBe(true)
    expect(hydrated.query).toBe("sadA")
    expect(hydrated.searchInputValue).toBe("sadA")
  })

  test("pagination reducers append entries and compute hasMorePages", () => {
    const page1 = pipe(
      INITIAL_CATALOG_STATE,
      applyPageLoaded(
        [
          {
            id: "DBS1",
            entity: "STRAIN",
            title: "sadA-",
            summary: "",
            inStock: true,
            stockType: "regular",
            href: "/strains/DBS1",
            match: { _tag: "None" },
          },
        ],
        2,
        { strainNextCursor: 10, plasmidNextCursor: 0 },
      ),
    )
    expect(hasMorePages(page1, 3)).toBe(true)

    const page2 = pipe(
      page1,
      applyEntityChange("strain"),
      applyGroupChange("gwdi"),
      applyMoreLoaded(
        [
          {
            id: "DBS2",
            entity: "STRAIN",
            title: "myoB-",
            summary: "",
            inStock: false,
            stockType: "gwdi",
            href: "/strains/DBS2",
            match: { _tag: "None" },
          },
        ],
        { strainNextCursor: 0, plasmidNextCursor: 0 },
      ),
    )
    expect(page2.entries).toHaveLength(2)
    expect(hasMorePages(page2, 3)).toBe(false)
  })
})

describe("catalog-list/graphql", () => {
  test("decodeSearchStocksPayload decodes valid entries and skips malformed ones", () => {
    const decoded = decodeSearchStocksPayload(URL_CONFIG)({
      searchStocks: {
        results: [
          {
            id: "DBS1",
            entity: "STRAIN",
            field: "GENOTYPE",
            display_text: "sadA-",
            stock_label: "sadA- strain",
            summary: "Mutant",
            in_stock: true,
            stock_type: "gwdi",
            score: 12.5,
          },
          { id: "BAD", entity: "OTHER" },
        ],
      },
    })
    pipe(
      decoded,
      Ematch(
        () => {
          expect.unreachable("expected decoded search entries")
        },
        (entries) => {
          expect(entries).toHaveLength(1)
          const first = entries[0]
          expect(first?.title).toBe("sadA- strain")
          expect(first?.href).toBe(
            "https://dictybase.org/stockcenter/strains/DBS1",
          )
          expect(
            first && isSome(first.match) && first.match.value.showValue,
          ).toBe(true)
        },
      ),
    )
    expect(formatCatalogFieldLabel("PUBLIC_NOTE")).toBe("Public note")
  })

  test("decodeBrowseListPayload decodes browse streams and reports missing paths", () => {
    const decoded = decodeBrowseListPayload(
      "listPlasmids",
      "plasmids",
      "PLASMID",
      "name",
      URL_CONFIG,
    )({
      listPlasmids: {
        nextCursor: 20,
        totalCount: 40,
        plasmids: [
          { id: "DBP1", name: "pGFP", summary: "Vector", in_stock: true },
        ],
      },
    })
    pipe(
      decoded,
      Ematch(
        () => {
          expect.unreachable("expected decoded browse stream")
        },
        (stream) => {
          expect(stream.nextCursor).toBe(20)
          expect(stream.totalCount).toBe(40)
          expect(stream.entries[0]?.title).toBe("pGFP")
          expect(
            stream.entries[0] && isNone(stream.entries[0].match),
          ).toBe(true)
        },
      ),
    )

    const missing = decodeBrowseListPayload(
      "listPlasmids",
      "plasmids",
      "PLASMID",
      "name",
      URL_CONFIG,
    )({})
    expect(EisLeft(missing) && missing.left.type).toBe("DecodeError")
  })
})
