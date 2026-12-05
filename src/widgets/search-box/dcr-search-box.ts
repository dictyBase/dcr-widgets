import * as E from "fp-ts/Either"
import { constVoid, pipe } from "fp-ts/function"
import {
  fromNullable as OfromNullable,
  map as Omap,
  none as Onone,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import { match as Bmatch } from "fp-ts/boolean"
import { trim as Strim } from "fp-ts/string"
import {
  LitElement,
  type PropertyDeclaration,
  type TemplateResult,
  unsafeCSS,
} from "lit"

import { minStringLength, runTask } from "../../shared/fp"
import { type DcrUrlConfig, resolveCatalogHref } from "../../shared/url"
import { buildNavItems, fetchStockSuggestions } from "./graphql"
import { activeIndexLens } from "./optics"
import {
  applyClearInput,
  applyCloseDropdown,
  applyDebounceStart,
  applyFocusInput,
  applyInputChange,
  applySuggestionsError,
  applySuggestionsLoaded,
  INITIAL_SEARCH_STATE,
  stepKeyDown,
} from "./state"
import stylesText from "./styles.css?inline"
import {
  DCR_SEARCH_BOX_TAG,
  type DcrSelectDetail,
  type DcrSize,
  type DcrSubmitDetail,
  type DcrTarget,
  type DcrTheme,
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_PLACEHOLDER,
  DEFAULT_STOCKCENTER_URL,
  type NavigateAction,
  type NavigateHandler,
  type NavItem,
  QUERY_LIMIT,
  type SearchBoxState,
} from "./types"
import { renderSearchBoxView, type ViewCallbacks } from "./view"

const defaultNavigateHandler: NavigateHandler = (href, target) => {
  pipe(
    target === "_blank",
    Bmatch(
      () => {
        window.location.assign(href)
      },
      () => {
        window.open(href, "_blank", "noopener,noreferrer")
      },
    ),
  )
}

/**
 * Embeddable Lit + Tailwind CSS v4 Web Component replicating the
 * Dicty Stock Center landing page autocomplete search bar.
 */
class DcrSearchBoxElement extends LitElement {
  static override readonly shadowRootOptions: ShadowRootInit = {
    mode: "open",
    delegatesFocus: true,
  }

  static override readonly styles = unsafeCSS(stylesText)

  static override readonly properties: Readonly<
    Record<string, PropertyDeclaration>
  > = {
    graphqlUrl: { attribute: "graphql-url", type: String },
    stockcenterUrl: { attribute: "stockcenter-url", type: String },
    strainUrlTemplate: { attribute: "strain-url-template", type: String },
    plasmidUrlTemplate: { attribute: "plasmid-url-template", type: String },
    catalogUrlTemplate: { attribute: "catalog-url-template", type: String },
    placeholder: { type: String },
    debounceMs: { attribute: "debounce-ms", type: Number },
    minChars: { attribute: "min-chars", type: Number },
    target: { type: String },
    theme: { type: String, reflect: true },
    size: { type: String, reflect: true },
    showHero: { attribute: "show-hero", type: Boolean, reflect: true },
    backdrop: { type: Boolean, reflect: true },
    navigateHandler: { attribute: false },
    searchState: { state: true },
  }

  declare graphqlUrl: string
  declare stockcenterUrl: string
  declare strainUrlTemplate: string
  declare plasmidUrlTemplate: string
  declare catalogUrlTemplate: string
  declare placeholder: string
  declare debounceMs: number
  declare minChars: number
  declare target: DcrTarget
  declare theme: DcrTheme
  declare size: DcrSize
  declare showHero: boolean
  declare backdrop: boolean
  declare navigateHandler: NavigateHandler
  declare private searchState: SearchBoxState

  #debounceTimer: Option<ReturnType<typeof setTimeout>>
  #abortController: Option<AbortController>
  #documentPointerListenerAttached: boolean
  readonly #callbacks: ViewCallbacks

  constructor() {
    super()
    this.graphqlUrl = DEFAULT_GRAPHQL_URL
    this.stockcenterUrl = DEFAULT_STOCKCENTER_URL
    this.strainUrlTemplate = ""
    this.plasmidUrlTemplate = ""
    this.catalogUrlTemplate = ""
    this.placeholder = DEFAULT_PLACEHOLDER
    this.debounceMs = DEFAULT_DEBOUNCE_MS
    this.minChars = DEFAULT_MIN_CHARS
    this.target = "_self"
    this.theme = "dicty"
    this.size = "lg"
    this.showHero = false
    this.backdrop = false
    this.navigateHandler = defaultNavigateHandler
    this.searchState = INITIAL_SEARCH_STATE
    this.#debounceTimer = Onone
    this.#abortController = Onone
    this.#documentPointerListenerAttached = false
    this.#callbacks = {
      onInput: (event) => this.handleInput(event),
      onFocus: () => this.handleFocus(),
      onKeyDown: (event) => this.handleKeyDown(event),
      onClear: () => this.handleClear(),
      onSubmit: (event) => this.handleSubmit(event),
      onItemClick: (item) => this.createItemClickHandler(item),
      onItemHover: (index) => this.createItemHoverHandler(index),
      onBackdropClick: () => this.handleBackdropClick(),
    }
  }

  override connectedCallback(): void {
    super.connectedCallback()
    pipe(
      this.#documentPointerListenerAttached,
      Bmatch(
        () => {
          document.addEventListener(
            "pointerdown",
            this.handleDocumentPointerDown,
          )
          this.#documentPointerListenerAttached = true
        },
        constVoid,
      ),
    )
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.cancelPendingWork()
    pipe(
      this.#documentPointerListenerAttached,
      Bmatch(constVoid, () => {
        document.removeEventListener(
          "pointerdown",
          this.handleDocumentPointerDown,
        )
        this.#documentPointerListenerAttached = false
      }),
    )
  }

  override render(): TemplateResult {
    const urlConfig = this.getUrlConfig()
    const navItems = buildNavItems({
      suggestions: this.searchState.suggestions,
      searchTerm: this.searchState.searchTerm,
      urlConfig,
    })
    return renderSearchBoxView({
      state: this.searchState,
      navItems,
      placeholder: this.placeholder,
      urlConfig,
      minChars: this.minChars,
      size: this.size,
      target: this.target,
      showHero: this.showHero,
      backdrop: this.backdrop,
      callbacks: this.#callbacks,
    })
  }

  private getUrlConfig(): DcrUrlConfig {
    const config: DcrUrlConfig = {
      stockcenterUrl: this.stockcenterUrl,
      strainUrlTemplate: this.strainUrlTemplate,
      plasmidUrlTemplate: this.plasmidUrlTemplate,
      catalogUrlTemplate: this.catalogUrlTemplate,
    }
    return config
  }

  private getNavItems(): ReadonlyArray<NavItem> {
    return buildNavItems({
      suggestions: this.searchState.suggestions,
      searchTerm: this.searchState.searchTerm,
      urlConfig: this.getUrlConfig(),
    })
  }

  private createItemClickHandler(item: NavItem): (event: MouseEvent) => void {
    const handleEvent = (event: MouseEvent): void => {
      this.handleItemClick(item, event)
    }
    return handleEvent
  }

  private createItemHoverHandler(index: number): () => void {
    const handleHover = (): void => {
      this.handleItemHover(index)
    }
    return handleHover
  }

  private clearDebounceTimer(): void {
    pipe(this.#debounceTimer, Omap(clearTimeout))
    this.#debounceTimer = Onone
  }

  private abortInflightRequest(): void {
    pipe(
      this.#abortController,
      Omap((controller) => {
        controller.abort()
      }),
    )
    this.#abortController = Onone
  }

  private cancelPendingWork(): void {
    this.clearDebounceTimer()
    this.abortInflightRequest()
  }

  private scheduleSearch(rawQuery: string): void {
    this.cancelPendingWork()
    const trimmedQuery = Strim(rawQuery)
    pipe(
      trimmedQuery,
      minStringLength(this.minChars),
      Bmatch(constVoid, () => {
        this.#debounceTimer = Osome(
          setTimeout(() => {
            this.#debounceTimer = Onone
            this.executeSearch(trimmedQuery)
          }, this.debounceMs),
        )
      }),
    )
  }

  private executeSearch(searchTerm: string): void {
    this.abortInflightRequest()
    const controller = new AbortController()
    this.#abortController = Osome(controller)
    this.searchState = applyDebounceStart(searchTerm)(this.searchState)

    void runTask(
      fetchStockSuggestions({
        graphqlUrl: this.graphqlUrl,
        query: searchTerm,
        limit: QUERY_LIMIT,
        signal: controller.signal,
      }),
    ).then((result) => {
      pipe(
        controller.signal.aborted,
        Bmatch(
          () => {
            this.#abortController = Onone
            pipe(
              result,
              E.match(
                (error) => {
                  this.searchState = applySuggestionsError(error.message)(
                    this.searchState,
                  )
                },
                (suggestions) => {
                  this.searchState = applySuggestionsLoaded(suggestions)(
                    this.searchState,
                  )
                },
              ),
            )
          },
          constVoid,
        ),
      )
    })
  }

  private readonly handleDocumentPointerDown = (event: PointerEvent): void => {
    pipe(
      this.searchState.isOpen && !event.composedPath().includes(this),
      Bmatch(constVoid, () => {
        this.searchState = applyCloseDropdown(this.searchState)
      }),
    )
  }

  private handleInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement
    const nextValue = inputEl.value
    this.searchState = applyInputChange(this.minChars, nextValue)(
      this.searchState,
    )
    this.scheduleSearch(nextValue)
  }

  private handleFocus(): void {
    this.searchState = applyFocusInput(this.minChars)(this.searchState)
  }

  private handleClear(): void {
    this.cancelPendingWork()
    this.searchState = applyClearInput(this.searchState)
    pipe(
      OfromNullable(
        this.shadowRoot?.querySelector<HTMLInputElement>("#dcr-combobox-input"),
      ),
      Omap((input) => {
        input.focus()
      }),
    )
  }

  private handleBackdropClick(): void {
    this.searchState = applyCloseDropdown(this.searchState)
  }

  private handleItemHover(index: number): void {
    this.searchState = activeIndexLens.set(index)(this.searchState)
  }

  private dispatchSelectAndNavigate(item: NavItem): void {
    const detail: DcrSelectDetail = {
      item,
      href: item.href,
      query: this.searchState.searchTerm,
    }
    const selectEvent = new CustomEvent<DcrSelectDetail>("dcr-select", {
      detail,
      bubbles: true,
      composed: true,
      cancelable: true,
    })
    const allowed = this.dispatchEvent(selectEvent)
    pipe(
      allowed,
      Bmatch(constVoid, () => {
        this.navigateHandler(item.href, this.target)
      }),
    )
  }

  private dispatchSubmitAndNavigate(query: string): void {
    const href = resolveCatalogHref(this.getUrlConfig(), query)
    const detail: DcrSubmitDetail = { query, href }
    const submitEvent = new CustomEvent<DcrSubmitDetail>("dcr-submit", {
      detail,
      bubbles: true,
      composed: true,
      cancelable: true,
    })
    const allowed = this.dispatchEvent(submitEvent)
    pipe(
      allowed,
      Bmatch(constVoid, () => {
        this.navigateHandler(href, this.target)
      }),
    )
  }

  private runNavigateAction(action: NavigateAction): void {
    pipe(
      action.kind === "select",
      Bmatch(
        () => {
          pipe(
            action.kind === "submit",
            Bmatch(constVoid, () => {
              this.dispatchSubmitAndNavigate(
                (action as { kind: "submit"; query: string }).query,
              )
            }),
          )
        },
        () => {
          this.dispatchSelectAndNavigate(
            (action as { kind: "select"; item: NavItem }).item,
          )
        },
      ),
    )
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const outcome = stepKeyDown({
      state: this.searchState,
      navItems: this.getNavItems(),
      key: event.key,
      isComposing: event.isComposing,
      keyCode: event.keyCode,
      minChars: this.minChars,
    })
    pipe(
      outcome.preventDefault,
      Bmatch(constVoid, () => {
        event.preventDefault()
      }),
    )
    this.searchState = outcome.state
    this.runNavigateAction(outcome.action)
  }

  private handleItemClick(item: NavItem, event: MouseEvent): void {
    this.searchState = applyCloseDropdown(this.searchState)
    const detail: DcrSelectDetail = {
      item,
      href: item.href,
      query: this.searchState.searchTerm,
    }
    const selectEvent = new CustomEvent<DcrSelectDetail>("dcr-select", {
      detail,
      bubbles: true,
      composed: true,
      cancelable: true,
    })
    const allowed = this.dispatchEvent(selectEvent)
    pipe(
      allowed,
      Bmatch(
        () => {
          event.preventDefault()
        },
        () => {
          pipe(
            this.navigateHandler === defaultNavigateHandler,
            Bmatch(
              () => {
                event.preventDefault()
                this.navigateHandler(item.href, this.target)
              },
              constVoid,
            ),
          )
        },
      ),
    )
  }

  private handleSubmit(event: Event): void {
    event.preventDefault()
    const query = Strim(this.searchState.inputValue)
    pipe(
      query,
      minStringLength(this.minChars),
      Bmatch(constVoid, () => {
        this.searchState = applyCloseDropdown(this.searchState)
        this.dispatchSubmitAndNavigate(query)
      }),
    )
  }
}

const registerDcrSearchBox = (tagName: string = DCR_SEARCH_BOX_TAG): void => {
  pipe(
    customElements.get(tagName),
    (existing) => existing === undefined,
    Bmatch(constVoid, () => {
      customElements.define(tagName, DcrSearchBoxElement)
    }),
  )
}

declare global {
  interface HTMLElementTagNameMap {
    [DCR_SEARCH_BOX_TAG]: DcrSearchBoxElement
  }
}

export { DcrSearchBoxElement, registerDcrSearchBox }
