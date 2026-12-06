import type { Option } from "fp-ts/Option"

import type {
  DcrTarget,
  DcrTheme,
  NavigateHandler,
  StockEntityKind,
} from "../search-box/types"

const DCR_CATALOG_LIST_TAG = "dcr-catalog-list"
const DEFAULT_CATALOG_PLACEHOLDER =
  "Filter catalog by gene, strain, plasmid, or phenotype…"
const DEFAULT_PAGE_SIZE = 20
const SEARCH_FETCH_LIMIT = 50
const SUMMARY_MAX_CHARS = 180

type CatalogEntityFilter = "all" | "strain" | "plasmid"
type CatalogGroupFilter =
  | "all"
  | "regular"
  | "gwdi"
  | "bacterial"
  | "goldenbraid"
type CatalogViewMode = "list" | "table"
type CatalogStatus = "idle" | "loading" | "loadingMore" | "ready" | "error"

type SearchMatchInfo = Readonly<{
  field: string
  fieldLabel: string
  displayText: string
  showValue: boolean
  score: number
}>

type CatalogEntry = Readonly<{
  id: string
  entity: StockEntityKind
  title: string
  summary: string
  inStock: boolean
  stockType: string
  href: string
  match: Option<SearchMatchInfo>
}>

type BrowseCursors = Readonly<{
  strainNextCursor: number
  plasmidNextCursor: number
}>

type CatalogListState = Readonly<{
  searchInputValue: string
  query: string
  entity: CatalogEntityFilter
  group: CatalogGroupFilter
  onlyInStock: boolean
  view: CatalogViewMode
  status: CatalogStatus
  entries: ReadonlyArray<CatalogEntry>
  totalCount: number
  cursors: BrowseCursors
  errorMessage: Option<string>
}>

type DcrItemSelectDetail = Readonly<{
  item: CatalogEntry
  id: string
  entity: StockEntityKind
  title: string
  inStock: boolean
  href: string
  query: string
}>

type DcrFilterChangeDetail = Readonly<{
  query: string
  entity: CatalogEntityFilter
  group: CatalogGroupFilter
  onlyInStock: boolean
  view: CatalogViewMode
}>

type CatalogGroupOption = Readonly<{
  value: CatalogGroupFilter
  label: string
}>

export {
  DCR_CATALOG_LIST_TAG,
  DEFAULT_CATALOG_PLACEHOLDER,
  DEFAULT_PAGE_SIZE,
  SEARCH_FETCH_LIMIT,
  SUMMARY_MAX_CHARS,
}

export type {
  BrowseCursors,
  CatalogEntityFilter,
  CatalogEntry,
  CatalogGroupFilter,
  CatalogGroupOption,
  CatalogListState,
  CatalogStatus,
  CatalogViewMode,
  DcrFilterChangeDetail,
  DcrItemSelectDetail,
  DcrTarget,
  DcrTheme,
  NavigateHandler,
  SearchMatchInfo,
  StockEntityKind,
}
