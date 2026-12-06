import type { Option } from "fp-ts/Option"

import type { StockEntityKind } from "../../shared/decode"
import type { DcrTarget, NavigateHandler } from "../../shared/lit"

const DCR_SEARCH_BOX_TAG = "dcr-search-box"
const DEFAULT_GRAPHQL_URL = "https://graphql.dictybase.dev/graphql"
const DEFAULT_STOCKCENTER_URL = "https://dictybase.dev/stockcenter"
const DEFAULT_PLACEHOLDER =
  "Enter 3 or more characters to search strains and plasmids"
const DEFAULT_DEBOUNCE_MS = 400
const DEFAULT_MIN_CHARS = 3
const QUERY_LIMIT = 12
const DISPLAY_LIMIT = 4

type DcrTheme = "dicty" | "nord" | "dark"
type DcrSize = "lg" | "md" | "sm"

type StockSuggestion = Readonly<{
  id: string
  entity: StockEntityKind
  field: string
  displayText: string
}>

type EntityNavItem = Readonly<{
  kind: "entity"
  entity: StockEntityKind
  id: string
  descriptor: string
  subtitle: string
  href: string
  showTopDivider: boolean
}>

type CatalogFooterNavItem = Readonly<{
  kind: "catalogFooter"
  label: string
  href: string
}>

type NavItem = EntityNavItem | CatalogFooterNavItem

type SearchStatus = "idle" | "loading" | "ready" | "error"

type SearchBoxState = Readonly<{
  inputValue: string
  searchTerm: string
  isOpen: boolean
  activeIndex: number
  status: SearchStatus
  suggestions: ReadonlyArray<StockSuggestion>
  errorMessage: Option<string>
}>

type DcrSelectDetail = Readonly<{
  item: NavItem
  href: string
  query: string
}>

type DcrSubmitDetail = Readonly<{
  query: string
  href: string
}>

type SelectNavigateAction = Readonly<{ kind: "select"; item: NavItem }>
type SubmitNavigateAction = Readonly<{ kind: "submit"; query: string }>
type NoneNavigateAction = Readonly<{ kind: "none" }>

type NavigateAction =
  | SelectNavigateAction
  | SubmitNavigateAction
  | NoneNavigateAction

type KeyStepOutcome = Readonly<{
  state: SearchBoxState
  preventDefault: boolean
  action: NavigateAction
}>

const isEntityNavItem = (item: NavItem): item is EntityNavItem =>
  item.kind === "entity"

const isCatalogFooterNavItem = (item: NavItem): item is CatalogFooterNavItem =>
  item.kind === "catalogFooter"

const isSelectAction = (
  action: NavigateAction,
): action is SelectNavigateAction => action.kind === "select"

const isSubmitAction = (
  action: NavigateAction,
): action is SubmitNavigateAction => action.kind === "submit"

const isNoneAction = (action: NavigateAction): action is NoneNavigateAction =>
  action.kind === "none"

export {
  DCR_SEARCH_BOX_TAG,
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_PLACEHOLDER,
  DEFAULT_STOCKCENTER_URL,
  DISPLAY_LIMIT,
  QUERY_LIMIT,
  isCatalogFooterNavItem,
  isEntityNavItem,
  isNoneAction,
  isSelectAction,
  isSubmitAction,
}

export type {
  CatalogFooterNavItem,
  DcrSelectDetail,
  DcrSize,
  DcrSubmitDetail,
  DcrTarget,
  DcrTheme,
  EntityNavItem,
  KeyStepOutcome,
  NavigateAction,
  NavigateHandler,
  NavItem,
  NoneNavigateAction,
  SearchBoxState,
  SearchStatus,
  SelectNavigateAction,
  StockEntityKind,
  StockSuggestion,
  SubmitNavigateAction,
}
