import * as E from "fp-ts/Either"
import { constant, constVoid, pipe } from "fp-ts/function"
import {
  fromNullable as OfromNullable,
  getOrElse as OgetOrElse,
  map as Omap,
  none as Onone,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import { match as Bmatch } from "fp-ts/boolean"
import { size as Ssize, trim as Strim } from "fp-ts/string"
import {
  LitElement,
  type PropertyDeclaration,
  type PropertyValues,
  type TemplateResult,
  unsafeCSS,
} from "lit"

import { minStringLength, runTask } from "../../shared/fp"
import type { DcrUrlConfig } from "../../shared/url"
import type { DcrSelectDetail, DcrSubmitDetail } from "../search-box/types"
import {
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_STOCKCENTER_URL,
} from "../search-box/types"
import { fetchCatalogPage } from "./graphql"
import {
  applyClearSearchInput,
  applyCommitQuery,
  applyEntityChange,
  applyExternalQuery,
  applyGroupChange,
  applyLoadError,
  applyLoadMoreStart,
  applyLoadStart,
  applyMoreLoaded,
  applyOnlyInStockChange,
  applyPageLoaded,
  applySearchInput,
  applyViewModeChange,
  INITIAL_CATALOG_STATE,
  normalizeEntityFilter,
  normalizeGroupForEntity,
  normalizeViewMode,
} from "./state"
import stylesText from "./styles.css?inline"
import {
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
  type CatalogListState,
  type CatalogViewMode,
  DCR_CATALOG_LIST_TAG,
  type DcrFilterChangeDetail,
  type DcrItemSelectDetail,
  type DcrTarget,
  type DcrTheme,
  DEFAULT_CATALOG_PLACEHOLDER,
  DEFAULT_PAGE_SIZE,
  type NavigateHandler,
} from "./types"
import { type CatalogViewCallbacks, renderCatalogListView } from "./view"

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
 * Embeddable Lit + Tailwind CSS v4 Web Component rendering browseable and
 * searchable Dicty Stock Center strain and plasmid lists/tables.
 */
class DcrCatalogListElement extends LitElement {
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
    query: { type: String },
    entity: { type: String },
    group: { type: String },
    onlyInStock: { attribute: "only-in-stock", type: Boolean },
    view: { type: String },
    pageSize: { attribute: "page-size", type: Number },
    showSearch: { attribute: "show-search", type: Boolean },
    showFilters: { attribute: "show-filters", type: Boolean },
    showViewSwitcher: { attribute: "show-view-switcher", type: Boolean },
    heading: { type: String },
    searchBox: { attribute: "search-box", type: String },
    syncUrl: { attribute: "sync-url", type: Boolean },
    placeholder: { type: String },
    debounceMs: { attribute: "debounce-ms", type: Number },
    minChars: { attribute: "min-chars", type: Number },
    target: { type: String },
    theme: { type: String, reflect: true },
    navigateHandler: { attribute: false },
    catalogState: { state: true },
  }

  declare graphqlUrl: string
  declare stockcenterUrl: string
  declare strainUrlTemplate: string
  declare plasmidUrlTemplate: string
  declare catalogUrlTemplate: string
  declare query: string
  declare entity: CatalogEntityFilter
  declare group: CatalogGroupFilter
  declare onlyInStock: boolean
  declare view: CatalogViewMode
  declare pageSize: number
  declare showSearch: boolean
  declare showFilters: boolean
  declare showViewSwitcher: boolean
  declare heading: string
  declare searchBox: string
  declare syncUrl: boolean
  declare placeholder: string
  declare debounceMs: number
  declare minChars: number
  declare target: DcrTarget
  declare theme: DcrTheme
  declare navigateHandler: NavigateHandler
  declare private catalogState: CatalogListState

  #debounceTimer: Option<ReturnType<typeof setTimeout>>
  #abortController: Option<AbortController>
  #boundSearchBox: Option<Element>
  #popStateListenerAttached: boolean
  readonly #callbacks: CatalogViewCallbacks

  constructor() {
    super()
    this.graphqlUrl = DEFAULT_GRAPHQL_URL
    this.stockcenterUrl = DEFAULT_STOCKCENTER_URL
    this.strainUrlTemplate = ""
    this.plasmidUrlTemplate = ""
    this.catalogUrlTemplate = ""
    this.query = ""
    this.entity = "all"
    this.group = "all"
    this.onlyInStock = false
    this.view = "list"
    this.pageSize = DEFAULT_PAGE_SIZE
    this.showSearch = false
    this.showFilters = false
    this.showViewSwitcher = false
    this.heading = ""
    this.searchBox = ""
    this.syncUrl = false
    this.placeholder = DEFAULT_CATALOG_PLACEHOLDER
    this.debounceMs = DEFAULT_DEBOUNCE_MS
    this.minChars = DEFAULT_MIN_CHARS
    this.target = "_self"
    this.theme = "dicty"
    this.navigateHandler = defaultNavigateHandler
    this.catalogState = INITIAL_CATALOG_STATE
    this.#debounceTimer = Onone
    this.#abortController = Onone
    this.#boundSearchBox = Onone
    this.#popStateListenerAttached = false
    this.#callbacks = {
      onSearchInput: (event) => this.handleSearchInput(event),
      onSearchClear: () => this.handleSearchClear(),
      onEntityChange: (entity) => this.createEntityChangeHandler(entity),
      onGroupChange: (group) => this.createGroupChangeHandler(group),
      onOnlyInStockToggle: () => this.handleOnlyInStockToggle(),
      onViewModeChange: (view) => this.createViewModeHandler(view),
      onItemClick: (entry) => this.createItemClickHandler(entry),
      onLoadMore: () => this.handleLoadMore(),
      onRetry: () => this.handleRetry(),
    }
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.initializeStateFromPropsAndUrl()
    this.bindSearchBoxListener()
    this.bindPopStateListener()
    this.loadCatalogPage(false)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.cancelPendingWork()
    this.unbindSearchBoxListener()
    this.unbindPopStateListener()
  }

  override willUpdate(changedProperties: PropertyValues): void {
    pipe(
      this.hasUpdated,
      Bmatch(constVoid, () => {
        pipe(
          changedProperties.has("searchBox"),
          Bmatch(constVoid, () => {
            this.bindSearchBoxListener()
          }),
        )
        pipe(
          changedProperties.has("syncUrl"),
          Bmatch(constVoid, () => {
            this.bindPopStateListener()
          }),
        )

        const normalizedEntity = normalizeEntityFilter(this.entity)
        const normalizedGroup = normalizeGroupForEntity(
          normalizedEntity,
          this.group,
        )
        const normalizedView = normalizeViewMode(this.view)
        const trimmedQuery = Strim(this.query)

        const queryChanged =
          changedProperties.has("query") &&
          trimmedQuery !== this.catalogState.query
        const entityChanged =
          changedProperties.has("entity") &&
          normalizedEntity !== this.catalogState.entity
        const groupChanged =
          changedProperties.has("group") &&
          normalizedGroup !== this.catalogState.group
        const stockChanged =
          changedProperties.has("onlyInStock") &&
          this.onlyInStock !== this.catalogState.onlyInStock
        const viewChanged =
          changedProperties.has("view") &&
          normalizedView !== this.catalogState.view
        const configChanged =
          changedProperties.has("pageSize") ||
          changedProperties.has("graphqlUrl") ||
          changedProperties.has("stockcenterUrl") ||
          changedProperties.has("strainUrlTemplate") ||
          changedProperties.has("plasmidUrlTemplate") ||
          changedProperties.has("catalogUrlTemplate")

        pipe(
          entityChanged,
          Bmatch(constVoid, () => {
            this.catalogState = applyEntityChange(normalizedEntity)(
              this.catalogState,
            )
          }),
        )
        pipe(
          groupChanged,
          Bmatch(constVoid, () => {
            this.catalogState = applyGroupChange(normalizedGroup)(
              this.catalogState,
            )
          }),
        )
        pipe(
          stockChanged,
          Bmatch(constVoid, () => {
            this.catalogState = applyOnlyInStockChange(this.onlyInStock)(
              this.catalogState,
            )
          }),
        )
        pipe(
          viewChanged,
          Bmatch(constVoid, () => {
            this.catalogState = applyViewModeChange(normalizedView)(
              this.catalogState,
            )
          }),
        )
        pipe(
          queryChanged,
          Bmatch(constVoid, () => {
            this.catalogState = applyExternalQuery(trimmedQuery)(
              this.catalogState,
            )
          }),
        )
        pipe(
          queryChanged ||
            entityChanged ||
            groupChanged ||
            stockChanged ||
            configChanged,
          Bmatch(constVoid, () => {
            this.loadCatalogPage(false)
          }),
        )
      }),
    )
  }

  override render(): TemplateResult {
    return renderCatalogListView({
      state: this.catalogState,
      heading: this.heading,
      placeholder: this.placeholder,
      minChars: this.minChars,
      target: this.target,
      showSearch: this.showSearch,
      showFilters: this.showFilters,
      showViewSwitcher: this.showViewSwitcher,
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

  private initializeStateFromPropsAndUrl(): void {
    const baseEntity = normalizeEntityFilter(this.entity)
    const baseGroup = normalizeGroupForEntity(baseEntity, this.group)
    const baseView = normalizeViewMode(this.view)
    const baseQuery = Strim(this.query)

    const initial = pipe(
      INITIAL_CATALOG_STATE,
      applyEntityChange(baseEntity),
      applyGroupChange(baseGroup),
      applyOnlyInStockChange(this.onlyInStock),
      applyViewModeChange(baseView),
      applyExternalQuery(baseQuery),
    )

    this.catalogState = pipe(
      this.syncUrl,
      Bmatch(
        () => initial,
        () => this.applyUrlParamsToState(initial),
      ),
    )
  }

  private applyUrlParamsToState(state: CatalogListState): CatalogListState {
    const params = new URLSearchParams(window.location.search)
    const withEntity = pipe(
      OfromNullable(params.get("entity")),
      Omap(normalizeEntityFilter),
      Omap((ent) => applyEntityChange(ent)(state)),
      OgetOrElse(constant(state)),
    )
    const withGroup = pipe(
      OfromNullable(params.get("group")),
      Omap((rawGroup) =>
        applyGroupChange(normalizeGroupForEntity(withEntity.entity, rawGroup))(
          withEntity,
        ),
      ),
      OgetOrElse(constant(withEntity)),
    )
    const withStock = pipe(
      OfromNullable(params.get("in_stock")),
      Omap((rawStock) => applyOnlyInStockChange(rawStock === "true")(withGroup)),
      OgetOrElse(constant(withGroup)),
    )
    return pipe(
      OfromNullable(params.get("q")),
      Omap((q) => applyExternalQuery(q)(withStock)),
      OgetOrElse(constant(withStock)),
    )
  }

  private syncUrlSearchParams(): void {
    pipe(
      this.syncUrl,
      Bmatch(constVoid, () => {
        const next = new URLSearchParams(window.location.search)
        const trimmedQuery = Strim(this.catalogState.query)
        pipe(
          trimmedQuery,
          minStringLength(this.minChars),
          Bmatch(
            () => {
              next.delete("q")
            },
            () => {
              next.set("q", trimmedQuery)
            },
          ),
        )
        pipe(
          this.catalogState.entity === "all",
          Bmatch(
            () => {
              next.set("entity", this.catalogState.entity)
            },
            () => {
              next.delete("entity")
            },
          ),
        )
        pipe(
          this.catalogState.group === "all",
          Bmatch(
            () => {
              next.set("group", this.catalogState.group)
            },
            () => {
              next.delete("group")
            },
          ),
        )
        pipe(
          this.catalogState.onlyInStock,
          Bmatch(
            () => {
              next.delete("in_stock")
            },
            () => {
              next.set("in_stock", "true")
            },
          ),
        )
        const qs = next.toString()
        const nextUrl = pipe(
          pipe(qs, Ssize) > 0,
          Bmatch(
            () => window.location.pathname,
            () => `${window.location.pathname}?${qs}`,
          ),
        )
        window.history.replaceState({}, "", nextUrl)
      }),
    )
  }

  private readonly handlePopState = (): void => {
    this.catalogState = this.applyUrlParamsToState(this.catalogState)
    this.loadCatalogPage(false)
  }

  private bindPopStateListener(): void {
    pipe(
      this.syncUrl && !this.#popStateListenerAttached,
      Bmatch(
        () => {
          pipe(
            !this.syncUrl && this.#popStateListenerAttached,
            Bmatch(constVoid, () => {
              this.unbindPopStateListener()
            }),
          )
        },
        () => {
          window.addEventListener("popstate", this.handlePopState)
          this.#popStateListenerAttached = true
        },
      ),
    )
  }

  private unbindPopStateListener(): void {
    pipe(
      this.#popStateListenerAttached,
      Bmatch(constVoid, () => {
        window.removeEventListener("popstate", this.handlePopState)
        this.#popStateListenerAttached = false
      }),
    )
  }

  private readonly handleLinkedSubmit = (event: Event): void => {
    event.preventDefault()
    const customEvent = event as CustomEvent<DcrSubmitDetail>
    this.applyQueryFromExternalSource(customEvent.detail.query)
  }

  private readonly handleLinkedSelect = (event: Event): void => {
    const customEvent = event as CustomEvent<DcrSelectDetail>
    pipe(
      customEvent.detail.item.kind === "catalogFooter",
      Bmatch(constVoid, () => {
        event.preventDefault()
        this.applyQueryFromExternalSource(customEvent.detail.query)
      }),
    )
  }

  private applyQueryFromExternalSource(nextQuery: string): void {
    this.clearDebounceTimer()
    this.catalogState = applyExternalQuery(nextQuery)(this.catalogState)
    this.syncUrlSearchParams()
    this.dispatchFilterChange()
    this.loadCatalogPage(false)
  }

  private unbindSearchBoxListener(): void {
    pipe(
      this.#boundSearchBox,
      Omap((el) => {
        el.removeEventListener("dcr-submit", this.handleLinkedSubmit)
        el.removeEventListener("dcr-select", this.handleLinkedSelect)
      }),
    )
    this.#boundSearchBox = Onone
  }

  private bindSearchBoxListener(): void {
    this.unbindSearchBoxListener()
    const selector = Strim(this.searchBox)
    pipe(
      pipe(selector, Ssize) > 0,
      Bmatch(constVoid, () => {
        pipe(
          OfromNullable(document.querySelector(selector)),
          Omap((el) => {
            el.addEventListener("dcr-submit", this.handleLinkedSubmit)
            el.addEventListener("dcr-select", this.handleLinkedSelect)
            this.#boundSearchBox = Osome(el)
          }),
        )
      }),
    )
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

  private loadCatalogPage(isLoadMore: boolean): void {
    this.abortInflightRequest()
    const controller = new AbortController()
    this.#abortController = Osome(controller)
    this.catalogState = pipe(
      isLoadMore,
      Bmatch(
        () => applyLoadStart(this.catalogState),
        () => applyLoadMoreStart(this.catalogState),
      ),
    )

    void runTask(
      fetchCatalogPage({
        graphqlUrl: this.graphqlUrl,
        urlConfig: this.getUrlConfig(),
        query: this.catalogState.query,
        minChars: this.minChars,
        entity: this.catalogState.entity,
        group: this.catalogState.group,
        onlyInStock: this.catalogState.onlyInStock,
        pageSize: this.pageSize,
        cursors: this.catalogState.cursors,
        isLoadMore,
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
                  this.catalogState = applyLoadError(error.message)(
                    this.catalogState,
                  )
                },
                (payload) => {
                  this.catalogState = pipe(
                    isLoadMore,
                    Bmatch(
                      () =>
                        applyPageLoaded(
                          payload.entries,
                          payload.totalCount,
                          payload.cursors,
                        )(this.catalogState),
                      () =>
                        applyMoreLoaded(
                          payload.entries,
                          payload.cursors,
                        )(this.catalogState),
                    ),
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

  private dispatchFilterChange(): void {
    const detail: DcrFilterChangeDetail = {
      query: this.catalogState.query,
      entity: this.catalogState.entity,
      group: this.catalogState.group,
      onlyInStock: this.catalogState.onlyInStock,
      view: this.catalogState.view,
    }
    this.dispatchEvent(
      new CustomEvent<DcrFilterChangeDetail>("dcr-filter-change", {
        detail,
        bubbles: true,
        composed: true,
      }),
    )
  }

  private handleSearchInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement
    const nextValue = inputEl.value
    this.catalogState = applySearchInput(nextValue)(this.catalogState)
    this.clearDebounceTimer()

    const trimmed = Strim(nextValue)
    this.#debounceTimer = Osome(
      setTimeout(() => {
        this.#debounceTimer = Onone
        const committed = pipe(
          trimmed,
          minStringLength(this.minChars),
          Bmatch(
            () => "",
            () => trimmed,
          ),
        )
        pipe(
          committed === this.catalogState.query,
          Bmatch(
            () => {
              this.catalogState = applyCommitQuery(committed)(this.catalogState)
              this.syncUrlSearchParams()
              this.dispatchFilterChange()
              this.loadCatalogPage(false)
            },
            constVoid,
          ),
        )
      }, this.debounceMs),
    )
  }

  private handleSearchClear(): void {
    this.clearDebounceTimer()
    const hadQuery = pipe(Strim(this.catalogState.query), Ssize) > 0
    this.catalogState = applyClearSearchInput(this.catalogState)
    this.syncUrlSearchParams()
    pipe(
      hadQuery,
      Bmatch(constVoid, () => {
        this.dispatchFilterChange()
        this.loadCatalogPage(false)
      }),
    )
  }

  private createEntityChangeHandler(
    entity: CatalogEntityFilter,
  ): () => void {
    const handleEntity = (): void => {
      pipe(
        entity === this.catalogState.entity,
        Bmatch(
          () => {
            this.catalogState = applyEntityChange(entity)(this.catalogState)
            this.syncUrlSearchParams()
            this.dispatchFilterChange()
            this.loadCatalogPage(false)
          },
          constVoid,
        ),
      )
    }
    return handleEntity
  }

  private createGroupChangeHandler(group: CatalogGroupFilter): () => void {
    const handleGroup = (): void => {
      pipe(
        group === this.catalogState.group,
        Bmatch(
          () => {
            this.catalogState = applyGroupChange(group)(this.catalogState)
            this.syncUrlSearchParams()
            this.dispatchFilterChange()
            this.loadCatalogPage(false)
          },
          constVoid,
        ),
      )
    }
    return handleGroup
  }

  private handleOnlyInStockToggle(): void {
    this.catalogState = applyOnlyInStockChange(!this.catalogState.onlyInStock)(
      this.catalogState,
    )
    this.syncUrlSearchParams()
    this.dispatchFilterChange()
    this.loadCatalogPage(false)
  }

  private createViewModeHandler(view: CatalogViewMode): () => void {
    const handleView = (): void => {
      pipe(
        view === this.catalogState.view,
        Bmatch(
          () => {
            this.catalogState = applyViewModeChange(view)(this.catalogState)
            this.dispatchFilterChange()
          },
          constVoid,
        ),
      )
    }
    return handleView
  }

  private createItemClickHandler(
    entry: CatalogEntry,
  ): (event: MouseEvent) => void {
    const handleClick = (event: MouseEvent): void => {
      const detail: DcrItemSelectDetail = {
        item: entry,
        id: entry.id,
        entity: entry.entity,
        title: entry.title,
        inStock: entry.inStock,
        href: entry.href,
        query: this.catalogState.query,
      }
      const selectEvent = new CustomEvent<DcrItemSelectDetail>(
        "dcr-item-select",
        {
          detail,
          bubbles: true,
          composed: true,
          cancelable: true,
        },
      )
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
                  this.navigateHandler(entry.href, this.target)
                },
                constVoid,
              ),
            )
          },
        ),
      )
    }
    return handleClick
  }

  private handleLoadMore(): void {
    this.loadCatalogPage(true)
  }

  private handleRetry(): void {
    this.loadCatalogPage(false)
  }
}

const registerDcrCatalogList = (tagName: string = DCR_CATALOG_LIST_TAG): void => {
  pipe(
    customElements.get(tagName),
    (existing) => existing === undefined,
    Bmatch(constVoid, () => {
      customElements.define(tagName, DcrCatalogListElement)
    }),
  )
}

declare global {
  interface HTMLElementTagNameMap {
    [DCR_CATALOG_LIST_TAG]: DcrCatalogListElement
  }
}

export { DcrCatalogListElement, registerDcrCatalogList }
