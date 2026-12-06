import type {
  CatalogEntityFilter,
  CatalogEntry,
  CatalogGroupFilter,
  CatalogListState,
  CatalogViewMode,
  DcrTarget,
} from "../types"

type CatalogViewCallbacks = Readonly<{
  onSearchInput: (event: Event) => void
  onSearchClear: () => void
  onEntityChange: (entity: CatalogEntityFilter) => () => void
  onGroupChange: (group: CatalogGroupFilter) => () => void
  onOnlyInStockToggle: () => void
  onViewModeChange: (view: CatalogViewMode) => () => void
  onItemClick: (entry: CatalogEntry) => (event: MouseEvent) => void
  onLoadMore: () => void
  onRetry: () => void
}>

type CatalogViewModel = Readonly<{
  state: CatalogListState
  heading: string
  placeholder: string
  minChars: number
  target: DcrTarget
  showSearch: boolean
  showFilters: boolean
  showViewSwitcher: boolean
  callbacks: CatalogViewCallbacks
}>

type EntityTabOption = Readonly<{
  value: CatalogEntityFilter
  label: string
}>

type CardItemContext = Readonly<{
  entry: CatalogEntry
  target: DcrTarget
  callbacks: CatalogViewCallbacks
}>

type TableRowContext = CardItemContext & Readonly<{ showMatchColumn: boolean }>

export type {
  CardItemContext,
  CatalogViewCallbacks,
  CatalogViewModel,
  EntityTabOption,
  TableRowContext,
}
