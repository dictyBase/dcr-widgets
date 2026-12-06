import { fireEvent } from "@testing-library/dom"
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  type DcrSearchBoxElement,
  type DcrSelectDetail,
  type DcrSubmitDetail,
  DEFAULT_GRAPHQL_URL,
} from "../index"

const MOCK_SUGGESTIONS = {
  data: {
    listStockSuggestions: {
      limit: 12,
      totalCount: 3,
      suggestions: [
        {
          id: "DBS0236922",
          entity: "STRAIN",
          field: "GENOTYPE",
          display_text: "axeA1,sadA-[sadA-KO]",
          score: 1010.9,
        },
        {
          id: "DBS0349793",
          entity: "STRAIN",
          field: "SYNONYM",
          display_text: "SadA tail",
          score: 1000.0,
        },
        {
          id: "DBP0000123",
          entity: "PLASMID",
          field: "PLASMID_NAME",
          display_text: "pSadA-GFP",
          score: 980.0,
        },
      ],
    },
  },
}

const flushMicrotasks = (): Promise<void> =>
  Promise.resolve()
    .then(() => Promise.resolve())
    .then(() => {})

const mountWidget = (
  configure?: (el: DcrSearchBoxElement) => void,
): Promise<DcrSearchBoxElement> => {
  const widget = document.createElement("dcr-search-box") as DcrSearchBoxElement
  configure?.(widget)
  document.body.appendChild(widget)
  return widget.updateComplete.then(() => widget)
}

const queryShadow = <T extends Element>(host: Element, selector: string): T => {
  const node = host.shadowRoot?.querySelector<T>(selector)
  expect(node).not.toBeNull()
  return node as T
}

const mockJsonFetch = (payload: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  )

const triggerQuery = (
  widget: DcrSearchBoxElement,
  value: string,
): Promise<DcrSearchBoxElement> => {
  const input = queryShadow<HTMLInputElement>(widget, "#dcr-combobox-input")
  fireEvent.input(input, { target: { value } })
  return widget.updateComplete
    .then(() => vi.advanceTimersByTimeAsync(400))
    .then(() => flushMicrotasks())
    .then(() => widget.updateComplete)
    .then(() => widget)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.innerHTML = ""
})

describe("<dcr-search-box> web component", () => {
  test("upgrades with default green theme, Shadow Parts, and switches themes/sizes on the same instance", () =>
    mountWidget().then((widget) => {
      expect(widget.tagName.toLowerCase()).toBe("dcr-search-box")
      expect(widget.theme).toBe("dicty")
      expect(widget.getAttribute("theme")).toBe("dicty")
      expect(widget.size).toBe("lg")
      expect(widget.shadowRoot).not.toBeNull()
      expect(queryShadow(widget, '[part="bar"]')).toBeInTheDocument()
      expect(queryShadow(widget, '[part="submit"]')).toBeInTheDocument()
      expect(widget.shadowRoot?.querySelector('[part="hero"]')).toBeNull()

      const input = queryShadow<HTMLInputElement>(widget, '[part="input"]')
      expect(input).toHaveAttribute("role", "combobox")
      expect(input).toHaveAttribute("aria-expanded", "false")
      expect(input).toHaveAttribute("aria-controls", "dcr-results-listbox")

      widget.setAttribute("theme", "nord")
      widget.setAttribute("size", "sm")
      widget.setAttribute("show-hero", "")

      return widget.updateComplete.then(() => {
        expect(widget.theme).toBe("nord")
        expect(widget.size).toBe("sm")
        expect(widget.showHero).toBe(true)
        expect(queryShadow(widget, '[part="hero"]')).toHaveTextContent(
          "Explore the Catalog",
        )

        widget.setAttribute("theme", "dark")
        return widget.updateComplete.then(() => {
          expect(widget.theme).toBe("dark")
        })
      })
    }))

  test("waits for min-chars, debounces GraphQL suggestions, and resolves Option A base URL links", () => {
    vi.useFakeTimers()
    const fetchSpy = mockJsonFetch(MOCK_SUGGESTIONS)

    return mountWidget((el) => {
      el.setAttribute("stockcenter-url", "https://dictybase.org/stockcenter/")
    }).then((widget) => {
      const input = queryShadow<HTMLInputElement>(widget, "#dcr-combobox-input")
      fireEvent.input(input, { target: { value: "sa" } })
      vi.advanceTimersByTime(500)
      expect(fetchSpy).not.toHaveBeenCalled()

      return triggerQuery(widget, "sadA").then(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(1)
        const callArgs = fetchSpy.mock.calls.at(0)
        expect(callArgs?.at(0)).toBe(DEFAULT_GRAPHQL_URL)

        const options = widget.shadowRoot?.querySelectorAll('[role="option"]')
        expect(options).toHaveLength(4)
        expect(options?.item(0)?.getAttribute("href")).toBe(
          "https://dictybase.org/stockcenter/strains/DBS0236922",
        )
        expect(options?.item(2)?.getAttribute("href")).toBe(
          "https://dictybase.org/stockcenter/plasmids/DBP0000123",
        )
        expect(
          queryShadow(widget, '[part="badge-strain"]'),
        ).toHaveTextContent("strain")
        expect(
          queryShadow(widget, '[part="badge-plasmid"]'),
        ).toHaveTextContent("plasmid")

        const footer = queryShadow<HTMLAnchorElement>(
          widget,
          '[part="footer-link"]',
        )
        expect(footer).toHaveTextContent('See all search results for "sadA"')
        expect(footer.getAttribute("href")).toBe(
          "https://dictybase.org/stockcenter/catalog?q=sadA",
        )
      })
    })
  })

  test("applies Option C URL template overrides and falls back cleanly to Option A when omitted", () => {
    vi.useFakeTimers()
    mockJsonFetch(MOCK_SUGGESTIONS)

    return mountWidget((el) => {
      el.setAttribute("stockcenter-url", "https://mirror.dictybase.org/stock")
      el.setAttribute(
        "strain-url-template",
        "https://mylab.edu/stocks?strain={id}",
      )
      el.setAttribute(
        "catalog-url-template",
        "https://mylab.edu/stocks?search={query}",
      )
    })
      .then((widget) => triggerQuery(widget, "sad A"))
      .then((widget) => {
        const options = widget.shadowRoot?.querySelectorAll('[role="option"]')
        expect(options?.item(0)?.getAttribute("href")).toBe(
          "https://mylab.edu/stocks?strain=DBS0236922",
        )
        // plasmid-url-template omitted -> falls back to Option A stockcenter-url
        expect(options?.item(2)?.getAttribute("href")).toBe(
          "https://mirror.dictybase.org/stock/plasmids/DBP0000123",
        )
        expect(options?.item(3)?.getAttribute("href")).toBe(
          "https://mylab.edu/stocks?search=sad%20A",
        )
      })
  })

  test("supports keyboard navigation, IME guard, cancelable dcr-select/dcr-submit events, clear, and click-away", () => {
    vi.useFakeTimers()
    mockJsonFetch(MOCK_SUGGESTIONS)
    const navigateSpy = vi.fn()
    const selectEvents: Array<DcrSelectDetail> = []
    const submitEvents: Array<DcrSubmitDetail> = []

    return mountWidget((el) => {
      el.navigateHandler = navigateSpy
      el.addEventListener("dcr-select", (event) => {
        const customEvent = event as CustomEvent<DcrSelectDetail>
        customEvent.preventDefault()
        selectEvents.push(customEvent.detail)
      })
      el.addEventListener("dcr-submit", (event) => {
        const customEvent = event as CustomEvent<DcrSubmitDetail>
        submitEvents.push(customEvent.detail)
      })
    })
      .then((widget) => triggerQuery(widget, "sadA"))
      .then((widget) => {
        const input = queryShadow<HTMLInputElement>(
          widget,
          "#dcr-combobox-input",
        )

        fireEvent.keyDown(input, { key: "Enter", isComposing: true })
        expect(submitEvents).toHaveLength(0)

        fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })
        expect(submitEvents).toHaveLength(0)

        fireEvent.keyDown(input, { key: "ArrowDown" })
        return widget.updateComplete.then(() => {
          expect(input).toHaveAttribute(
            "aria-activedescendant",
            "dcr-option-0",
          )

          fireEvent.keyDown(input, { key: "ArrowDown" })
          return widget.updateComplete.then(() => {
            expect(input).toHaveAttribute(
              "aria-activedescendant",
              "dcr-option-1",
            )

            fireEvent.keyDown(input, { key: "ArrowUp" })
            return widget.updateComplete.then(() => {
              expect(input).toHaveAttribute(
                "aria-activedescendant",
                "dcr-option-0",
              )

              fireEvent.keyDown(input, { key: "Enter" })
              return widget.updateComplete.then(() => {
                expect(selectEvents).toHaveLength(1)
                expect(selectEvents.at(0)?.href).toBe(
                  "https://dictybase.dev/stockcenter/strains/DBS0236922",
                )
                expect(navigateSpy).not.toHaveBeenCalled()

                fireEvent.keyDown(input, { key: "ArrowDown" })
                return widget.updateComplete.then(() => {
                  expect(
                    queryShadow(widget, "#dcr-results-listbox"),
                  ).toBeInTheDocument()

                  fireEvent.keyDown(input, { key: "Escape" })
                  return widget.updateComplete.then(() => {
                    expect(
                      widget.shadowRoot?.querySelector("#dcr-results-listbox"),
                    ).toBeNull()

                    fireEvent.keyDown(input, { key: "Enter" })
                    return widget.updateComplete.then(() => {
                      expect(submitEvents).toHaveLength(1)
                      expect(submitEvents.at(0)?.href).toBe(
                        "https://dictybase.dev/stockcenter/catalog?q=sadA",
                      )
                      expect(navigateSpy).toHaveBeenCalledWith(
                        "https://dictybase.dev/stockcenter/catalog?q=sadA",
                        "_self",
                      )

                      const clearBtn = queryShadow<HTMLButtonElement>(
                        widget,
                        '[part="clear"]',
                      )
                      fireEvent.click(clearBtn)
                      return widget.updateComplete.then(() => {
                        expect(input.value).toBe("")
                        expect(
                          widget.shadowRoot?.querySelector('[part="clear"]'),
                        ).toBeNull()
                      })
                    })
                  })
                })
              })
            })
          })
        })
      })
  })

  test("renders a graceful direct catalog link (using Option C template if provided) when GraphQL fetch fails", () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("Failed to fetch"),
    )

    return mountWidget((el) => {
      el.setAttribute(
        "catalog-url-template",
        "https://custom.dictybase.org/find?term={query}",
      )
    })
      .then((widget) => triggerQuery(widget, "myoB"))
      .then((widget) => {
        const footerLink = queryShadow<HTMLAnchorElement>(
          widget,
          '[part="footer-link"]',
        )
        expect(footerLink).toHaveTextContent(
          'Search “myoB” in Dicty Stock Center →',
        )
        expect(footerLink.getAttribute("href")).toBe(
          "https://custom.dictybase.org/find?term=myoB",
        )

        document.dispatchEvent(new Event("pointerdown", { bubbles: true }))
        return widget.updateComplete.then(() => {
          expect(
            widget.shadowRoot?.querySelector("#dcr-results-listbox"),
          ).toBeNull()
        })
      })
  })

  test("resets debounce timer on rapid typing and aborts stale in-flight responses", () => {
    vi.useFakeTimers()
    const resolvers: Array<(response: Response) => void> = []
    const signals: Array<AbortSignal | undefined> = []

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce((_input, init) => {
        signals.push(init?.signal ?? undefined)
        return new Promise<Response>((resolve) => {
          resolvers.push(resolve)
        })
      })
      .mockImplementationOnce((_input, init) => {
        signals.push(init?.signal ?? undefined)
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_SUGGESTIONS), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        )
      })

    return mountWidget().then((widget) => {
      const input = queryShadow<HTMLInputElement>(widget, "#dcr-combobox-input")
      fireEvent.input(input, { target: { value: "sad" } })
      vi.advanceTimersByTime(200)
      fireEvent.input(input, { target: { value: "sad1" } })
      return vi.advanceTimersByTimeAsync(400).then(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(1)
        expect(signals.at(0)?.aborted).toBe(false)

        // Typing a newer query aborts the in-flight request immediately
        fireEvent.input(input, { target: { value: "sadA" } })
        expect(signals.at(0)?.aborted).toBe(true)

        return vi
          .advanceTimersByTimeAsync(400)
          .then(() => flushMicrotasks())
          .then(() => widget.updateComplete)
          .then(() => {
            expect(fetchSpy).toHaveBeenCalledTimes(2)
            // Late resolution of the aborted first request must be ignored
            resolvers.at(0)?.(
              new Response(
                JSON.stringify({
                  data: { listStockSuggestions: { suggestions: [] } },
                }),
                {
                  status: 200,
                  headers: { "Content-Type": "application/json" },
                },
              ),
            )
            return flushMicrotasks()
              .then(() => widget.updateComplete)
              .then(() => {
                const options =
                  widget.shadowRoot?.querySelectorAll('[role="option"]')
                expect(options).toHaveLength(4)
              })
          })
      })
    })
  })

  test("cancels pending work on disconnect and re-attaches outside-click listener on reconnect", () => {
    vi.useFakeTimers()
    const fetchSpy = mockJsonFetch(MOCK_SUGGESTIONS)

    return mountWidget().then((widget) => {
      const input = queryShadow<HTMLInputElement>(widget, "#dcr-combobox-input")
      fireEvent.input(input, { target: { value: "sadA" } })
      widget.remove()
      vi.advanceTimersByTime(500)
      expect(fetchSpy).not.toHaveBeenCalled()

      document.body.appendChild(widget)
      return widget.updateComplete
        .then(() => triggerQuery(widget, "sadA"))
        .then(() => {
          expect(
            queryShadow(widget, "#dcr-results-listbox"),
          ).toBeInTheDocument()
          document.dispatchEvent(new Event("pointerdown", { bubbles: true }))
          return widget.updateComplete.then(() => {
            expect(
              widget.shadowRoot?.querySelector("#dcr-results-listbox"),
            ).toBeNull()
          })
        })
    })
  })

  test("falls back to lg size tokens when given an invalid size attribute", () =>
    mountWidget((el) => {
      el.setAttribute("size", "invalid")
    }).then((widget) => {
      const bar = queryShadow(widget, '[part="bar"]')
      expect(bar.className).toContain("h-[70px]")
    }))

  test("preserves native anchor clicks with default navigateHandler and intercepts with custom handler or canceled dcr-select", () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify(MOCK_SUGGESTIONS), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    )

    return mountWidget()
      .then((widget) => triggerQuery(widget, "sadA"))
      .then((widget) => {
        const firstOption = queryShadow<HTMLAnchorElement>(
          widget,
          "#dcr-option-0",
        )
        const preventedStates: Array<boolean> = []
        const stopJsdomNavigation = (event: Event): void => {
          preventedStates.push(event.defaultPrevented)
          event.preventDefault()
        }
        document.addEventListener("click", stopJsdomNavigation, { once: true })

        const nativeClick = new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          composed: true,
        })
        firstOption.dispatchEvent(nativeClick)
        expect(preventedStates).toEqual([false])

        const customNavigate = vi.fn()
        widget.navigateHandler = customNavigate
        return triggerQuery(widget, "sadA").then(() => {
          const secondOption = queryShadow<HTMLAnchorElement>(
            widget,
            "#dcr-option-0",
          )
          const customClick = new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
          })
          secondOption.dispatchEvent(customClick)
          expect(customClick.defaultPrevented).toBe(true)
          expect(customNavigate).toHaveBeenCalledWith(
            "https://dictybase.dev/stockcenter/strains/DBS0236922",
            "_self",
          )

          customNavigate.mockClear()
          widget.addEventListener("dcr-select", (event) => {
            event.preventDefault()
          })
          return triggerQuery(widget, "sadA").then(() => {
            const thirdOption = queryShadow<HTMLAnchorElement>(
              widget,
              "#dcr-option-0",
            )
            const canceledClick = new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
            })
            thirdOption.dispatchEvent(canceledClick)
            expect(canceledClick.defaultPrevented).toBe(true)
            expect(customNavigate).not.toHaveBeenCalled()
          })
        })
      })
  })
})
