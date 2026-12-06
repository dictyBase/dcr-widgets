import { fireEvent } from "@testing-library/dom"
import { match as Bmatch } from "fp-ts/boolean"
import { pipe } from "fp-ts/function"
import { afterEach, expect, test, vi } from "vitest"

import { match, matchConst } from "../../../shared/fp"
import type { DcrSearchBoxElement } from "../../search-box/index"
import "../../search-box/index"
import {
  DCR_CATALOG_LIST_TAG,
  type DcrCatalogListElement,
  type DcrFilterChangeDetail,
  type DcrItemSelectDetail,
} from "../index"

const MOCK_STRAIN_LIST_PAGE_1 = {
  data: {
    listStrains: {
      nextCursor: 10,
      totalCount: 25,
      strains: [
        {
          id: "DBS0236922",
          label: "axeA1, <i>sadA</i><sup>-</sup>",
          summary: "Cell-substrate adhesion mutant in <i>Dictyostelium</i>.",
          in_stock: true,
        },
      ],
    },
  },
}

const MOCK_STRAIN_LIST_PAGE_2 = {
  data: {
    listStrains: {
      nextCursor: 0,
      totalCount: 25,
      strains: [
        {
          id: "DBS0349793",
          label: "myoB-",
          summary: "Myosin IB null mutant strain.",
          in_stock: false,
        },
      ],
    },
  },
}

const MOCK_PLASMID_LIST = {
  data: {
    listPlasmids: {
      nextCursor: 0,
      totalCount: 12,
      plasmids: [
        {
          id: "DBP0000123",
          name: "pSadA-GFP",
          summary: "GFP fusion expression vector.",
          in_stock: true,
        },
      ],
    },
  },
}

const MOCK_GWDI_LIST = {
  data: {
    listStrains: {
      nextCursor: 0,
      totalCount: 3,
      strains: [
        {
          id: "DBS0350111",
          label: "gwdi-sadA",
          summary: "GWDI insertional mutant.",
          in_stock: true,
        },
      ],
    },
  },
}

const MOCK_SEARCH_STOCKS = {
  data: {
    searchStocks: {
      limit: 50,
      totalCount: 2,
      results: [
        {
          id: "DBS0236922",
          entity: "STRAIN",
          field: "GENOTYPE",
          display_text: "axeA1,sadA-[sadA-KO]",
          score: 1010.9,
          summary: "Cell-substrate adhesion mutant.",
          stock_label: "sadA-",
          in_stock: true,
          stock_type: "regular",
        },
        {
          id: "DBP0000123",
          entity: "PLASMID",
          field: "SUMMARY",
          display_text: "Duplicate summary text that should stay hidden",
          score: 950.0,
          summary: "GFP fusion plasmid for sadA rescue.",
          stock_label: "pSadA-GFP",
          in_stock: false,
          stock_type: "regular",
        },
      ],
    },
  },
}

const MOCK_SUGGESTIONS = {
  data: {
    listStockSuggestions: {
      limit: 12,
      totalCount: 1,
      suggestions: [
        {
          id: "DBS0236922",
          entity: "STRAIN",
          field: "GENOTYPE",
          display_text: "axeA1,sadA-[sadA-KO]",
          score: 1010.9,
        },
      ],
    },
  },
}

const flushMicrotasks = (): Promise<void> =>
  Promise.resolve()
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => {})

const flushRealTimers = (): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 10)
  }).then(() => flushMicrotasks())

const jsonResponse = (payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })

const mountCatalog = (
  configure?: (el: DcrCatalogListElement) => void,
): Promise<DcrCatalogListElement> => {
  const widget = document.createElement(
    DCR_CATALOG_LIST_TAG,
  ) as DcrCatalogListElement
  configure?.(widget)
  document.body.appendChild(widget)
  return flushRealTimers()
    .then(() => widget.updateComplete)
    .then(() => widget)
}

const queryShadow = <T extends Element>(host: Element, selector: string): T => {
  const node = host.shadowRoot?.querySelector<T>(selector)
  expect(node).not.toBeNull()
  return node as T
}

const findShadowButton = (
  host: Element,
  selector: string,
  text: string,
): HTMLButtonElement => {
  const found = Array.from(
    host.shadowRoot?.querySelectorAll<HTMLButtonElement>(selector) ?? [],
  ).find((btn) => btn.textContent?.trim() === text)
  expect(found).toBeDefined()
  return found as HTMLButtonElement
}

type MockRequest = Readonly<{
  query: string
  variables: Record<string, unknown>
}>

const mockFetchByQuery = (onQuery: (request: MockRequest) => unknown) =>
  vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as MockRequest
    return Promise.resolve(jsonResponse(onQuery(body)))
  })

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.replaceState({}, "", "/")
  document.body.innerHTML = ""
})

test("loads browse pages for strains and plasmids, renders bio markup, and appends with Load more", () => {
  const fetchSpy = mockFetchByQuery(
    match<MockRequest, unknown>(MOCK_PLASMID_LIST, [
      matchConst(
        ({ query, variables }) =>
          query.includes("listStrains") && variables["cursor"] === 0,
        MOCK_STRAIN_LIST_PAGE_1,
      ),
      matchConst(
        ({ query }) => query.includes("listStrains"),
        MOCK_STRAIN_LIST_PAGE_2,
      ),
    ]),
  )

  return mountCatalog((el) => {
    el.setAttribute("heading", "Stock Catalog")
    el.setAttribute("stockcenter-url", "https://dictybase.org/stockcenter/")
  }).then((widget) => {
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(queryShadow(widget, '[part="heading"]')).toHaveTextContent(
      "Stock Catalog",
    )
    expect(queryShadow(widget, '[part="summary-bar"]')).toHaveTextContent(
      "Showing 2 of 37 stocks",
    )

    const cards = widget.shadowRoot?.querySelectorAll('[part="card"]')
    expect(cards).toHaveLength(2)
    const firstLink = queryShadow<HTMLAnchorElement>(widget, '[part="item-link"]')
    expect(firstLink.getAttribute("href")).toBe(
      "https://dictybase.org/stockcenter/strains/DBS0236922",
    )
    expect(firstLink.querySelector("i")).toHaveTextContent("sadA")
    expect(firstLink.querySelector("sup")).toHaveTextContent("-")
    expect(queryShadow(widget, '[part="availability"]')).toHaveTextContent(
      "Available",
    )

    const loadMoreBtn = queryShadow<HTMLButtonElement>(
      widget,
      '[part="load-more"]',
    )
    fireEvent.click(loadMoreBtn)

    return flushRealTimers()
      .then(() => widget.updateComplete)
      .then(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(3)
        expect(widget.shadowRoot?.querySelectorAll('[part="card"]')).toHaveLength(
          3,
        )
        expect(widget.shadowRoot?.querySelector('[part="load-more"]')).toBeNull()
      })
  })
})

test("filters by entity, sub-group, and availability and toggles List/Table views", () => {
  const filterEvents: Array<DcrFilterChangeDetail> = []
  mockFetchByQuery(
    match<MockRequest, unknown>(MOCK_STRAIN_LIST_PAGE_1, [
      matchConst(
        ({ query }) => query.includes("listPlasmids"),
        MOCK_PLASMID_LIST,
      ),
      matchConst(({ variables }) => {
        const filter = variables["filter"] as Record<string, unknown> | undefined
        return filter?.["strain_type"] === "GWDI"
      }, MOCK_GWDI_LIST),
    ]),
  )

  return mountCatalog((el) => {
    el.setAttribute("show-filters", "")
    el.setAttribute("show-view-switcher", "")
    el.addEventListener("dcr-filter-change", (event) => {
      const customEvent = event as CustomEvent<DcrFilterChangeDetail>
      filterEvents.push(customEvent.detail)
    })
  }).then((widget) => {
    fireEvent.click(findShadowButton(widget, '[part="filter-pill"]', "Strains"))

    return flushRealTimers()
      .then(() => widget.updateComplete)
      .then(() => {
        fireEvent.click(
          findShadowButton(widget, '[part="filter-pill"]', "GWDI Strains"),
        )

        return flushRealTimers()
          .then(() => widget.updateComplete)
          .then(() => {
            expect(queryShadow(widget, '[part="item-link"]')).toHaveTextContent(
              "gwdi-sadA",
            )

            fireEvent.click(
              findShadowButton(widget, '[part="view-button"]', "Table"),
            )

            return widget.updateComplete.then(() => {
              expect(queryShadow(widget, '[part="table"]')).toBeInTheDocument()
              expect(
                widget.shadowRoot?.querySelectorAll('[part="row"]'),
              ).toHaveLength(1)
              expect(filterEvents.at(-1)).toEqual({
                query: "",
                entity: "strain",
                group: "gwdi",
                onlyInStock: false,
                view: "table",
              })
            })
          })
      })
  })
})

test("runs searchStocks in search mode, hides SUMMARY match value, and supports built-in show-search input", () => {
  const fetchSpy = mockFetchByQuery(
    match<MockRequest, unknown>(MOCK_PLASMID_LIST, [
      matchConst(
        ({ query }) => query.includes("searchStocks"),
        MOCK_SEARCH_STOCKS,
      ),
      matchConst(
        ({ query }) => query.includes("listStrains"),
        MOCK_STRAIN_LIST_PAGE_1,
      ),
    ]),
  )

  return mountCatalog((el) => {
    el.setAttribute("show-search", "")
    el.setAttribute(
      "strain-url-template",
      "https://mylab.edu/reagents?strain={id}",
    )
  }).then((widget) => {
    vi.useFakeTimers()
    const searchInput = queryShadow<HTMLInputElement>(
      widget,
      '[part="search-input"]',
    )
    fireEvent.input(searchInput, { target: { value: "sadA" } })

    return widget.updateComplete
      .then(() => vi.advanceTimersByTimeAsync(400))
      .then(() => vi.advanceTimersByTimeAsync(10))
      .then(() => flushMicrotasks())
      .then(() => widget.updateComplete)
      .then(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: expect.stringContaining("SearchStocks"),
          }),
        )
        const links = widget.shadowRoot?.querySelectorAll<HTMLAnchorElement>(
          '[part="item-link"]',
        )
        expect(links?.item(0)?.getAttribute("href")).toBe(
          "https://mylab.edu/reagents?strain=DBS0236922",
        )
        const matchFooters =
          widget.shadowRoot?.querySelectorAll('[part="match-footer"]')
        expect(matchFooters).toHaveLength(2)
        expect(matchFooters?.item(0)).toHaveTextContent(
          "Matches Genotype “axeA1,sadA-[sadA-KO]”",
        )
        expect(matchFooters?.item(1)).toHaveTextContent("Matches Summary")
        expect(matchFooters?.item(1)).not.toHaveTextContent(
          "Duplicate summary text",
        )
      })
  })
})

test("connects zero-JS to <dcr-search-box> via search-box selector and reads sync-url params", () => {
  window.history.replaceState({}, "", "/catalog?q=sadA")
  mockFetchByQuery(
    match<MockRequest, unknown>(MOCK_PLASMID_LIST, [
      matchConst(
        ({ query }) => query.includes("searchStocks"),
        MOCK_SEARCH_STOCKS,
      ),
      matchConst(
        ({ query }) => query.includes("listStockSuggestions"),
        MOCK_SUGGESTIONS,
      ),
      matchConst(
        ({ query }) => query.includes("listStrains"),
        MOCK_STRAIN_LIST_PAGE_1,
      ),
    ]),
  )

  const searchBox = document.createElement(
    "dcr-search-box",
  ) as DcrSearchBoxElement
  searchBox.id = "top-search"
  document.body.appendChild(searchBox)

  return mountCatalog((el) => {
    el.setAttribute("sync-url", "")
    el.setAttribute("search-box", "#top-search")
  }).then((catalog) => {
    expect(queryShadow(catalog, '[part="summary-bar"]')).toHaveTextContent(
      "Found 2 matching stocks for “sadA”",
    )

    const searchInput = queryShadow<HTMLInputElement>(
      searchBox,
      "#dcr-combobox-input",
    )
    fireEvent.input(searchInput, { target: { value: "myoB" } })
    fireEvent.keyDown(searchInput, { key: "Enter" })

    return flushRealTimers()
      .then(() => catalog.updateComplete)
      .then(() => {
        expect(queryShadow(catalog, '[part="summary-bar"]')).toHaveTextContent(
          "Found 2 matching stocks for “myoB”",
        )
        expect(window.location.search).toContain("q=myoB")
      })
  })
})

test("dispatches cancelable dcr-item-select and recovers from GraphQL error on retry", () => {
  const selectEvents: Array<DcrItemSelectDetail> = []
  const navigateSpy = vi.fn()
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(new TypeError("Network down"))
    .mockRejectedValueOnce(new TypeError("Network down"))
    .mockImplementation((_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as MockRequest
      return Promise.resolve(
        jsonResponse(
          pipe(
            body.query.includes("listStrains"),
            Bmatch<unknown>(
              () => MOCK_PLASMID_LIST,
              () => MOCK_STRAIN_LIST_PAGE_1,
            ),
          ),
        ),
      )
    })

  return mountCatalog((el) => {
    el.navigateHandler = navigateSpy
    el.addEventListener("dcr-item-select", (event) => {
      const customEvent = event as CustomEvent<DcrItemSelectDetail>
      customEvent.preventDefault()
      selectEvents.push(customEvent.detail)
    })
  }).then((widget) => {
    expect(queryShadow(widget, '[part="error"]')).toHaveTextContent(
      "Unable to load catalog entries right now.",
    )

    fireEvent.click(queryShadow(widget, '[part="retry-button"]'))
    return flushRealTimers()
      .then(() => widget.updateComplete)
      .then(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(4)
        const link = queryShadow<HTMLAnchorElement>(widget, '[part="item-link"]')
        fireEvent.click(link)
        expect(selectEvents).toHaveLength(1)
        expect(selectEvents.at(0)?.id).toBe("DBS0236922")
        expect(navigateSpy).not.toHaveBeenCalled()
      })
  })
})

test("supports Bmatch-style explicit target='_blank' rel attribute on item links", () => {
  mockFetchByQuery(({ query }) =>
    pipe(
      query.includes("listStrains"),
      Bmatch<unknown>(
        () => MOCK_PLASMID_LIST,
        () => MOCK_STRAIN_LIST_PAGE_1,
      ),
    ),
  )

  return mountCatalog((el) => {
    el.setAttribute("target", "_blank")
  }).then((widget) => {
    const link = queryShadow<HTMLAnchorElement>(widget, '[part="item-link"]')
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
  })
})
