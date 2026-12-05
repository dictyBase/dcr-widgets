import type { Option } from "fp-ts/Option"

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
type DcrTarget = "_self" | "_blank"
type StockEntityKind = "STRAIN" | "PLASMID"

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

type NavigateAction =
  | Readonly<{ kind: "select"; item: NavItem }>
  | Readonly<{ kind: "submit"; query: string }>
  | Readonly<{ kind: "none" }>

type KeyStepOutcome = Readonly<{
  state: SearchBoxState
  preventDefault: boolean
  action: NavigateAction
}>

type NavigateHandler = (href: string, target: DcrTarget) => void

export {
  DCR_SEARCH_BOX_TAG,
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_PLACEHOLDER,
  DEFAULT_STOCKCENTER_URL,
  DISPLAY_LIMIT,
  QUERY_LIMIT,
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
  SearchBoxState,
  SearchStatus,
  StockEntityKind,
  StockSuggestion,
}
