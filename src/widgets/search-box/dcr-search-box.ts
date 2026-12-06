import type { Endomorphism } from "fp-ts/Endomorphism"
import { pipe } from "fp-ts/function"
import { flatMap as IOflatMap, type IO } from "fp-ts/IO"
import { fromNullable as OfromNullable } from "fp-ts/Option"
import { trim as Strim } from "fp-ts/string"
import {
  LitElement,
  type PropertyDeclaration,
  type TemplateResult,
  unsafeCSS,
} from "lit"

import { AbortableTaskController } from "../../shared/controllers/abortable-task"
import { ExternalListenerController } from "../../shared/controllers/external-listeners"
import {
  match,
  matchRefinement,
  minStringLength,
  noopIO,
  optionToIO,
  runIO,
  whenIO,
} from "../../shared/fp"
import { formatGraphqlError } from "../../shared/graphql"
import {
  defaultNavigateHandler,
  dispatchCancelableEvent,
  handleAnchorNavigationIO,
  preventDefaultIO,
  registerElement,
  type DcrTarget,
  type NavigateHandler,
} from "../../shared/lit"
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
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_PLACEHOLDER,
  DEFAULT_STOCKCENTER_URL,
  isSelectAction,
  isSubmitAction,
  QUERY_LIMIT,
  type DcrSelectDetail,
  type DcrSize,
  type DcrSubmitDetail,
  type DcrTheme,
  type NavigateAction,
  type NavItem,
  type SearchBoxState,
  type SelectNavigateAction,
  type SubmitNavigateAction,
} from "./types"
import { renderSearchBoxView, type ViewCallbacks } from "./view"

const SEARCH_NETWORK_FALLBACK = "Live suggestions unavailable."

const focusInputIO = (input: HTMLInputElement): IO<void> => {
  const focus: IO<void> = () => {
    input.focus()
  }
  return focus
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

  readonly #searchTask: AbortableTaskController
  readonly #outsideClick: ExternalListenerController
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
    this.#searchTask = new AbortableTaskController(this)
    this.#outsideClick = new ExternalListenerController(this)
    this.#callbacks = {
      onInput: (event) => this.handleInput(event),
      onFocus: () => this.updateState(applyFocusInput(this.minChars)),
      onKeyDown: (event) => this.handleKeyDown(event),
      onClear: () => this.handleClear(),
      onSubmit: (event) => this.handleSubmit(event),
      onItemClick: (item) => this.createItemClickHandler(item),
      onItemHover: (index) => this.createItemHoverHandler(index),
      onBackdropClick: () => this.updateState(applyCloseDropdown),
    }
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.#outsideClick.attach(() => {
      document.addEventListener("pointerdown", this.handleDocumentPointerDown)
      return () => {
        document.removeEventListener(
          "pointerdown",
          this.handleDocumentPointerDown,
        )
      }
    })
  }

  override render(): TemplateResult {
    const urlConfig = this.getUrlConfig()
    return renderSearchBoxView({
      state: this.searchState,
      navItems: this.getNavItems(urlConfig),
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

  private updateState(update: Endomorphism<SearchBoxState>): void {
    this.searchState = update(this.searchState)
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

  private getNavItems(
    urlConfig: DcrUrlConfig = this.getUrlConfig(),
  ): ReadonlyArray<NavItem> {
    return buildNavItems({
      suggestions: this.searchState.suggestions,
      searchTerm: this.searchState.searchTerm,
      urlConfig,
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
      this.updateState(activeIndexLens.set(index))
    }
    return handleHover
  }

  private readonly closeDropdownIO: IO<void> = () => {
    this.updateState(applyCloseDropdown)
  }

  private navigateIO(href: string): IO<void> {
    const navigate: IO<void> = () => {
      this.navigateHandler(href, this.target)
    }
    return navigate
  }

  private scheduleSearchIO(trimmedQuery: string): IO<void> {
    const schedule: IO<void> = () => {
      this.#searchTask.schedule(
        this.debounceMs,
        () => {
          this.executeSearch(trimmedQuery)
        },
        true,
      )
    }
    return schedule
  }

  private scheduleSearch(rawQuery: string): void {
    this.#searchTask.cancel()
    const trimmedQuery = Strim(rawQuery)
    pipe(
      trimmedQuery,
      this.scheduleSearchIO.bind(this),
      whenIO(pipe(trimmedQuery, minStringLength(this.minChars))),
      runIO,
    )
  }

  private executeSearch(searchTerm: string): void {
    this.updateState(applyDebounceStart(searchTerm))
    this.#searchTask.run({
      buildTask: (signal) =>
        fetchStockSuggestions({
          graphqlUrl: this.graphqlUrl,
          query: searchTerm,
          limit: QUERY_LIMIT,
          signal,
        }),
      onError: (error) => {
        const message = pipe(
          error,
          formatGraphqlError(SEARCH_NETWORK_FALLBACK),
        )
        const applyError: IO<void> = () => {
          this.updateState(applySuggestionsError(message))
        }
        return applyError
      },
      onSuccess: (suggestions) => {
        const applyLoaded: IO<void> = () => {
          this.updateState(applySuggestionsLoaded(suggestions))
        }
        return applyLoaded
      },
    })
  }

  private readonly handleDocumentPointerDown = (event: PointerEvent): void => {
    const clickedOutsideOpenDropdown =
      this.searchState.isOpen && !event.composedPath().includes(this)
    pipe(this.closeDropdownIO, whenIO(clickedOutsideOpenDropdown), runIO)
  }

  private handleInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement
    const nextValue = inputEl.value
    this.updateState(applyInputChange(this.minChars, nextValue))
    this.scheduleSearch(nextValue)
  }

  private handleClear(): void {
    this.#searchTask.cancel()
    this.updateState(applyClearInput)
    pipe(
      this.shadowRoot?.querySelector<HTMLInputElement>("#dcr-combobox-input"),
      OfromNullable,
      optionToIO(focusInputIO),
      runIO,
    )
  }

  private readonly dispatchSelectIO = ({
    item,
  }: SelectNavigateAction): IO<void> =>
    pipe(
      dispatchCancelableEvent<DcrSelectDetail>(this, "dcr-select", {
        item,
        href: item.href,
        query: this.searchState.searchTerm,
      }),
      IOflatMap((allowed) => pipe(this.navigateIO(item.href), whenIO(allowed))),
    )

  private readonly dispatchSubmitIO = ({
    query,
  }: SubmitNavigateAction): IO<void> => {
    const href = resolveCatalogHref(this.getUrlConfig(), query)
    return pipe(
      dispatchCancelableEvent<DcrSubmitDetail>(this, "dcr-submit", {
        query,
        href,
      }),
      IOflatMap((allowed) => pipe(this.navigateIO(href), whenIO(allowed))),
    )
  }

  private runNavigateAction(action: NavigateAction): void {
    pipe(
      action,
      match<NavigateAction, IO<void>>(noopIO, [
        matchRefinement(isSelectAction, this.dispatchSelectIO),
        matchRefinement(isSubmitAction, this.dispatchSubmitIO),
      ]),
      runIO,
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
    pipe(event, preventDefaultIO, whenIO(outcome.preventDefault), runIO)
    this.searchState = outcome.state
    this.runNavigateAction(outcome.action)
  }

  private handleItemClick(item: NavItem, event: MouseEvent): void {
    this.updateState(applyCloseDropdown)
    pipe(
      dispatchCancelableEvent<DcrSelectDetail>(this, "dcr-select", {
        item,
        href: item.href,
        query: this.searchState.searchTerm,
      }),
      IOflatMap((allowed) =>
        handleAnchorNavigationIO({
          allowed,
          event,
          href: item.href,
          target: this.target,
          navigateHandler: this.navigateHandler,
        }),
      ),
      runIO,
    )
  }

  private handleSubmit(event: Event): void {
    event.preventDefault()
    const query = Strim(this.searchState.inputValue)
    const submitQueryIO: IO<void> = pipe(
      this.closeDropdownIO,
      IOflatMap(() => this.dispatchSubmitIO({ kind: "submit", query })),
    )
    pipe(
      submitQueryIO,
      whenIO(pipe(query, minStringLength(this.minChars))),
      runIO,
    )
  }
}

const registerDcrSearchBox = (tagName: string = DCR_SEARCH_BOX_TAG): void => {
  pipe(registerElement(tagName, DcrSearchBoxElement), runIO)
}

declare global {
  interface HTMLElementTagNameMap {
    [DCR_SEARCH_BOX_TAG]: DcrSearchBoxElement
  }
}

export { DcrSearchBoxElement, registerDcrSearchBox }
