import { DcrSearchBoxElement, registerDcrSearchBox } from "./dcr-search-box"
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
  DISPLAY_LIMIT,
  type EntityNavItem,
  type NavigateHandler,
  type NavItem,
  QUERY_LIMIT,
  type StockEntityKind,
  type StockSuggestion,
  type CatalogFooterNavItem,
} from "./types"

registerDcrSearchBox()

export {
  DCR_SEARCH_BOX_TAG,
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_GRAPHQL_URL,
  DEFAULT_MIN_CHARS,
  DEFAULT_PLACEHOLDER,
  DEFAULT_STOCKCENTER_URL,
  DISPLAY_LIMIT,
  DcrSearchBoxElement,
  QUERY_LIMIT,
  registerDcrSearchBox,
}

export type {
  CatalogFooterNavItem,
  DcrSelectDetail,
  DcrSize,
  DcrSubmitDetail,
  DcrTarget,
  DcrTheme,
  EntityNavItem,
  NavigateHandler,
  NavItem,
  StockEntityKind,
  StockSuggestion,
}
