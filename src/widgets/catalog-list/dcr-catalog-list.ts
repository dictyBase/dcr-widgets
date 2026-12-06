import { match as Bmatch } from "fp-ts/boolean"
import type { Endomorphism } from "fp-ts/Endomorphism"
import { flow, pipe } from "fp-ts/function"
import {
  bindTo as IdbindTo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import { flatMap as IOflatMap, type IO } from "fp-ts/IO"
import {
  flatMap as OflatMap,
  fromNullable as OfromNullable,
  fromPredicate as OfromPredicate,
} from "fp-ts/Option"
import { trim as Strim } from "fp-ts/string"
import {
  LitElement,
  type PropertyDeclaration,
  type PropertyValues,
  type TemplateResult,
  unsafeCSS,
} from "lit"

import { AbortableTaskController } from "../../shared/controllers/abortable-task"
import { ExternalListenerController } from "../../shared/controllers/external-listeners"
import {
  foldEndomorphisms,
  isNonEmptyString,
  minStringLength,
  optionToIO,
  runIO,
  whenFlagEndomorphism,
  whenIO,
} from "../../shared/fp"
import { formatGraphqlError } from "../../shared/graphql"
import {
  defaultNavigateHandler,
  dispatchCancelableEvent,
  dispatchComposedEvent,
  handleAnchorNavigationIO,
  preventDefaultIO,
  registerElement,
  type DcrTarget,
  type NavigateHandler,
} from "../../shared/lit"
import type { DcrUrlConfig } from "../../shared/url"
import {
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_STOCKCENTER_URL,
  type DcrSelectDetail,
  type DcrSubmitDetail,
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
  hydrateStateFromUrlParams,
  INITIAL_CATALOG_STATE,
  normalizeEntityFilter,
  normalizeGroupForEntity,
  normalizeViewMode,
} from "./state"
import stylesText from "./styles.css?inline"
import {
  DCR_CATALOG_LIST_TAG,
  DEFAULT_CATALOG_PLACEHOLDER,
  DEFAULT_PAGE_SIZE,
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
  type CatalogListState,
  type CatalogViewMode,
  type DcrFilterChangeDetail,
  type DcrItemSelectDetail,
  type DcrTheme,
} from "./types"
import { type CatalogViewCallbacks, renderCatalogListView } from "./view"

const CATALOG_NETWORK_FALLBACK = "Unable to load catalog entries right now."

type InitPropsInput = Readonly<{
  entity: CatalogEntityFilter
  group: CatalogGroupFilter
  onlyInStock: boolean
  view: CatalogViewMode
  query: string
  syncUrl: boolean
  search: string
}>
type InitPropsSeed = Readonly<{ input: InitPropsInput }>
type InitWithEntity = InitPropsSeed & Readonly<{ baseEntity: CatalogEntityFilter }>
type InitWithGroup = InitWithEntity & Readonly<{ baseGroup: CatalogGroupFilter }>
type InitWithView = InitWithGroup & Readonly<{ baseView: CatalogViewMode }>
type InitReady = InitWithView & Readonly<{ baseQuery: string }>

const toInitStateUpdate = ({
  input,
  baseEntity,
  baseGroup,
  baseView,
  baseQuery,
}: InitReady): Endomorphism<CatalogListState> =>
  foldEndomorphisms<CatalogListState>([
    applyEntityChange(baseEntity),
    applyGroupChange(baseGroup),
    applyOnlyInStockChange(input.onlyInStock),
    applyViewModeChange(baseView),
    applyExternalQuery(baseQuery),
    pipe(
      hydrateStateFromUrlParams(new URLSearchParams(input.search)),
      whenFlagEndomorphism(input.syncUrl),
    ),
  ])

const buildInitialStateUpdate: (
  input: InitPropsInput,
) => Endomorphism<CatalogListState> = flow(
  IdbindTo("input"),
  Idlet("baseEntity", ({ input }: InitPropsSeed) =>
    normalizeEntityFilter(input.entity),
  ),
  Idlet("baseGroup", ({ input, baseEntity }: InitWithEntity) =>
    normalizeGroupForEntity(baseEntity, input.group),
  ),
  Idlet("baseView", ({ input }: InitWithGroup) =>
    normalizeViewMode(input.view),
  ),
  Idlet("baseQuery", ({ input }: InitWithView) => Strim(input.query)),
  Idmap(toInitStateUpdate),
)

const CONFIG_PROP_KEYS: ReadonlyArray<string> = [
  "pageSize",
  "graphqlUrl",
  "stockcenterUrl",
  "strainUrlTemplate",
  "plasmidUrlTemplate",
  "catalogUrlTemplate",
]

const setOrDeleteParam = (
  params: URLSearchParams,
  key: string,
  shouldSet: boolean,
  value: string,
): void => {
  pipe(
    shouldSet,
    Bmatch(
      () => {
        params.delete(key)
      },
      () => {
        params.set(key, value)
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

  readonly #catalogTask: AbortableTaskController
  readonly #popStateListener: ExternalListenerController
  readonly #linkedSearchBox: ExternalListenerController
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
    this.#catalogTask = new AbortableTaskController(this)
    this.#popStateListener = new ExternalListenerController(this)
    this.#linkedSearchBox = new ExternalListenerController(this)
    this.#callbacks = {
      onSearchInput: (event) => this.handleSearchInput(event),
      onSearchClear: () => this.handleSearchClear(),
      onEntityChange: (entity) => this.createEntityChangeHandler(entity),
      onGroupChange: (group) => this.createGroupChangeHandler(group),
      onOnlyInStockToggle: () => this.handleOnlyInStockToggle(),
      onViewModeChange: (view) => this.createViewModeHandler(view),
      onItemClick: (entry) => this.createItemClickHandler(entry),
      onLoadMore: () => this.loadCatalogPage(true),
      onRetry: () => this.loadCatalogPage(false),
    }
  }

  private readonly reloadCatalogIO: IO<void> = () => {
    this.loadCatalogPage(false)
  }

  private readonly syncLinkedSearchBoxIO: IO<void> = () => {
    this.syncLinkedSearchBox()
  }

  private readonly syncPopStateIO: IO<void> = () => {
    this.syncPopStateListener()
  }

  private readonly dispatchAndReloadIO: IO<void> = () => {
    this.dispatchFilterChange()
    this.loadCatalogPage(false)
  }

  private commitFilterUpdateIO(update: Endomorphism<CatalogListState>): IO<void> {
    const commit: IO<void> = () => {
      this.commitFilterUpdate(update)
    }
    return commit
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.initializeStateFromPropsAndUrl()
    this.syncLinkedSearchBox()
    this.syncPopStateListener()
    this.loadCatalogPage(false)
  }

  override willUpdate(changedProperties: PropertyValues): void {
    const applyPropsIO: IO<void> = () => {
      this.applyChangedProperties(changedProperties)
    }
    pipe(applyPropsIO, whenIO(this.hasUpdated), runIO)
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

  private updateState(update: Endomorphism<CatalogListState>): void {
    this.catalogState = update(this.catalogState)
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

  private applyChangedProperties(changedProperties: PropertyValues): void {
    pipe(
      this.syncLinkedSearchBoxIO,
      whenIO(changedProperties.has("searchBox")),
      runIO,
    )
    pipe(this.syncPopStateIO, whenIO(changedProperties.has("syncUrl")), runIO)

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
    const configChanged = CONFIG_PROP_KEYS.some((key) =>
      changedProperties.has(key),
    )

    const stateUpdate = foldEndomorphisms<CatalogListState>([
      pipe(
        applyEntityChange(normalizedEntity),
        whenFlagEndomorphism(entityChanged),
      ),
      pipe(
        applyGroupChange(normalizedGroup),
        whenFlagEndomorphism(groupChanged),
      ),
      pipe(
        applyOnlyInStockChange(this.onlyInStock),
        whenFlagEndomorphism(stockChanged),
      ),
      pipe(applyViewModeChange(normalizedView), whenFlagEndomorphism(viewChanged)),
      pipe(applyExternalQuery(trimmedQuery), whenFlagEndomorphism(queryChanged)),
    ])
    this.updateState(stateUpdate)

    const needsReload =
      queryChanged ||
      entityChanged ||
      groupChanged ||
      stockChanged ||
      configChanged
    pipe(this.reloadCatalogIO, whenIO(needsReload), runIO)
  }

  private initializeStateFromPropsAndUrl(): void {
    this.catalogState = buildInitialStateUpdate({
      entity: this.entity,
      group: this.group,
      onlyInStock: this.onlyInStock,
      view: this.view,
      query: this.query,
      syncUrl: this.syncUrl,
      search: window.location.search,
    })(INITIAL_CATALOG_STATE)
  }

  private syncUrlSearchParams(): void {
    pipe(
      () => {
        const next = new URLSearchParams(window.location.search)
        const trimmedQuery = Strim(this.catalogState.query)
        setOrDeleteParam(
          next,
          "q",
          pipe(trimmedQuery, minStringLength(this.minChars)),
          trimmedQuery,
        )
        setOrDeleteParam(
          next,
          "entity",
          this.catalogState.entity !== "all",
          this.catalogState.entity,
        )
        setOrDeleteParam(
          next,
          "group",
          this.catalogState.group !== "all",
          this.catalogState.group,
        )
        setOrDeleteParam(
          next,
          "in_stock",
          this.catalogState.onlyInStock,
          "true",
        )
        const qs = next.toString()
        const nextUrl = pipe(
          isNonEmptyString(qs),
          Bmatch(
            () => window.location.pathname,
            () => `${window.location.pathname}?${qs}`,
          ),
        )
        window.history.replaceState({}, "", nextUrl)
      },
      whenIO(this.syncUrl),
      runIO,
    )
  }

  private readonly handlePopState = (): void => {
    this.updateState(
      hydrateStateFromUrlParams(new URLSearchParams(window.location.search)),
    )
    this.loadCatalogPage(false)
  }

  private syncPopStateListener(): void {
    this.#popStateListener.sync(this.syncUrl, () => {
      window.addEventListener("popstate", this.handlePopState)
      return () => {
        window.removeEventListener("popstate", this.handlePopState)
      }
    })
  }

  private readonly handleLinkedSubmit = (event: Event): void => {
    event.preventDefault()
    const customEvent = event as CustomEvent<DcrSubmitDetail>
    this.applyQueryFromExternalSource(customEvent.detail.query)
  }

  private readonly handleLinkedSelect = (event: Event): void => {
    const customEvent = event as CustomEvent<DcrSelectDetail>
    const applyLinkedQuery: IO<void> = () => {
      this.applyQueryFromExternalSource(customEvent.detail.query)
    }
    pipe(
      preventDefaultIO(event),
      IOflatMap(() => applyLinkedQuery),
      whenIO(customEvent.detail.item.kind === "catalogFooter"),
      runIO,
    )
  }

  private applyQueryFromExternalSource(nextQuery: string): void {
    this.#catalogTask.clearTimer()
    this.updateState(applyExternalQuery(nextQuery))
    this.syncUrlSearchParams()
    this.dispatchFilterChange()
    this.loadCatalogPage(false)
  }

  private syncLinkedSearchBox(): void {
    this.#linkedSearchBox.detach()
    const bindElement = (el: Element): IO<void> => {
      const attach: IO<void> = () => {
        this.#linkedSearchBox.attach(() => {
          el.addEventListener("dcr-submit", this.handleLinkedSubmit)
          el.addEventListener("dcr-select", this.handleLinkedSelect)
          return () => {
            el.removeEventListener("dcr-submit", this.handleLinkedSubmit)
            el.removeEventListener("dcr-select", this.handleLinkedSelect)
          }
        })
      }
      return attach
    }
    pipe(
      this.searchBox,
      Strim,
      OfromPredicate(isNonEmptyString),
      OflatMap((selector) => OfromNullable(document.querySelector(selector))),
      optionToIO(bindElement),
      runIO,
    )
  }

  private loadCatalogPage(isLoadMore: boolean): void {
    const startUpdate: Endomorphism<CatalogListState> = pipe(
      isLoadMore,
      Bmatch(
        () => applyLoadStart,
        () => applyLoadMoreStart,
      ),
    )
    this.updateState(startUpdate)

    this.#catalogTask.run({
      buildTask: (signal) =>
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
          signal,
        }),
      onError: (error) => {
        const message = pipe(
          error,
          formatGraphqlError(CATALOG_NETWORK_FALLBACK),
        )
        const applyError: IO<void> = () => {
          this.updateState(applyLoadError(message))
        }
        return applyError
      },
      onSuccess: (payload) => {
        const loadedUpdate: Endomorphism<CatalogListState> = pipe(
          isLoadMore,
          Bmatch(
            () =>
              applyPageLoaded(
                payload.entries,
                payload.totalCount,
                payload.cursors,
              ),
            () => applyMoreLoaded(payload.entries, payload.cursors),
          ),
        )
        const applyLoaded: IO<void> = () => {
          this.updateState(loadedUpdate)
        }
        return applyLoaded
      },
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
    pipe(dispatchComposedEvent(this, "dcr-filter-change", detail), runIO)
  }

  private commitFilterUpdate(update: Endomorphism<CatalogListState>): void {
    this.updateState(update)
    this.syncUrlSearchParams()
    this.dispatchFilterChange()
    this.loadCatalogPage(false)
  }

  private handleSearchInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement
    const nextValue = inputEl.value
    this.updateState(applySearchInput(nextValue))

    const trimmed = Strim(nextValue)
    this.#catalogTask.schedule(
      this.debounceMs,
      () => {
        const committed = pipe(
          trimmed,
          minStringLength(this.minChars),
          Bmatch(
            () => "",
            () => trimmed,
          ),
        )
        pipe(
          this.commitFilterUpdateIO(applyCommitQuery(committed)),
          whenIO(committed !== this.catalogState.query),
          runIO,
        )
      },
      false,
    )
  }

  private handleSearchClear(): void {
    this.#catalogTask.clearTimer()
    const hadQuery = isNonEmptyString(Strim(this.catalogState.query))
    this.updateState(applyClearSearchInput)
    this.syncUrlSearchParams()
    pipe(this.dispatchAndReloadIO, whenIO(hadQuery), runIO)
  }

  private createEntityChangeHandler(
    entity: CatalogEntityFilter,
  ): () => void {
    const handleEntity = (): void => {
      pipe(
        this.commitFilterUpdateIO(applyEntityChange(entity)),
        whenIO(entity !== this.catalogState.entity),
        runIO,
      )
    }
    return handleEntity
  }

  private createGroupChangeHandler(group: CatalogGroupFilter): () => void {
    const handleGroup = (): void => {
      pipe(
        this.commitFilterUpdateIO(applyGroupChange(group)),
        whenIO(group !== this.catalogState.group),
        runIO,
      )
    }
    return handleGroup
  }

  private handleOnlyInStockToggle(): void {
    this.commitFilterUpdate(
      applyOnlyInStockChange(!this.catalogState.onlyInStock),
    )
  }

  private createViewModeHandler(view: CatalogViewMode): () => void {
    const applyViewIO: IO<void> = () => {
      this.updateState(applyViewModeChange(view))
      this.dispatchFilterChange()
    }
    const handleView = (): void => {
      pipe(applyViewIO, whenIO(view !== this.catalogState.view), runIO)
    }
    return handleView
  }

  private createItemClickHandler(
    entry: CatalogEntry,
  ): (event: MouseEvent) => void {
    const handleClick = (event: MouseEvent): void => {
      pipe(
        dispatchCancelableEvent<DcrItemSelectDetail>(this, "dcr-item-select", {
          item: entry,
          id: entry.id,
          entity: entry.entity,
          title: entry.title,
          inStock: entry.inStock,
          href: entry.href,
          query: this.catalogState.query,
        }),
        IOflatMap((allowed) =>
          handleAnchorNavigationIO({
            allowed,
            event,
            href: entry.href,
            target: this.target,
            navigateHandler: this.navigateHandler,
          }),
        ),
        runIO,
      )
    }
    return handleClick
  }
}

const registerDcrCatalogList = (
  tagName: string = DCR_CATALOG_LIST_TAG,
): void => {
  pipe(registerElement(tagName, DcrCatalogListElement), runIO)
}

declare global {
  interface HTMLElementTagNameMap {
    [DCR_CATALOG_LIST_TAG]: DcrCatalogListElement
  }
}

export { DcrCatalogListElement, registerDcrCatalogList }
