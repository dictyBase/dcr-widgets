import {
  DcrCatalogListElement,
  registerDcrCatalogList,
} from "./dcr-catalog-list"
import {
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
  type CatalogStatus,
  type CatalogViewMode,
  DCR_CATALOG_LIST_TAG,
  type DcrFilterChangeDetail,
  type DcrItemSelectDetail,
  type DcrTarget,
  type DcrTheme,
  DEFAULT_CATALOG_PLACEHOLDER,
  DEFAULT_PAGE_SIZE,
  type NavigateHandler,
  SEARCH_FETCH_LIMIT,
  type SearchMatchInfo,
  type StockEntityKind,
  SUMMARY_MAX_CHARS,
} from "./types"

registerDcrCatalogList()

export {
  DCR_CATALOG_LIST_TAG,
  DEFAULT_CATALOG_PLACEHOLDER,
  DEFAULT_PAGE_SIZE,
  DcrCatalogListElement,
  SEARCH_FETCH_LIMIT,
  SUMMARY_MAX_CHARS,
  registerDcrCatalogList,
}

export type {
  CatalogEntityFilter,
  CatalogEntry,
  CatalogGroupFilter,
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
