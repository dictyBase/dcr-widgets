import type { Endomorphism } from "fp-ts/Endomorphism"
import { pipe } from "fp-ts/function"
import {
  fromNullable as OfromNullable,
  getOrElse as OgetOrElse,
  none as Onone,
  some as Osome,
} from "fp-ts/Option"
import {
  concat as RAconcat,
  findFirst as RAfindFirst,
} from "fp-ts/ReadonlyArray"
import { trim as Strim } from "fp-ts/string"
import { modify as Lmodify } from "monocle-ts/Lens"

import {
  foldEndomorphisms,
  fromOptionEndomorphism,
  minStringLength,
  stringEq,
} from "../../shared/fp"
import {
  cursorsLens,
  entityLens,
  entriesLens,
  errorMessageLens,
  groupLens,
  onlyInStockLens,
  queryLens,
  searchInputValueLens,
  statusLens,
  totalCountLens,
  viewLens,
} from "./optics"
import type {
  BrowseCursors,
  CatalogEntityFilter,
  CatalogEntry,
  CatalogGroupFilter,
  CatalogGroupOption,
  CatalogListState,
  CatalogViewMode,
} from "./types"

const INITIAL_CURSORS: BrowseCursors = {
  strainNextCursor: 0,
  plasmidNextCursor: 0,
}

const INITIAL_CATALOG_STATE: CatalogListState = {
  searchInputValue: "",
  query: "",
  entity: "all",
  group: "all",
  onlyInStock: false,
  view: "list",
  status: "idle",
  entries: [],
  totalCount: 0,
  cursors: INITIAL_CURSORS,
  errorMessage: Onone,
}

const STRAIN_GROUP_OPTIONS: ReadonlyArray<CatalogGroupOption> = [
  { value: "all", label: "All Strains" },
  { value: "regular", label: "Regular Strains" },
  { value: "gwdi", label: "GWDI Strains" },
  { value: "bacterial", label: "Bacterial Strains" },
]

const PLASMID_GROUP_OPTIONS: ReadonlyArray<CatalogGroupOption> = [
  { value: "all", label: "All Plasmids" },
  { value: "regular", label: "Regular Plasmids" },
  { value: "goldenbraid", label: "Golden Braid Plasmids" },
]

const ENTITY_VALUES: ReadonlyArray<CatalogEntityFilter> = [
  "all",
  "strain",
  "plasmid",
]

const VIEW_MODE_VALUES: ReadonlyArray<CatalogViewMode> = ["list", "table"]

const GROUP_VALUES_BY_ENTITY: Readonly<
  Record<CatalogEntityFilter, ReadonlyArray<CatalogGroupFilter>>
> = {
  all: ["all"],
  strain: ["all", "regular", "gwdi", "bacterial"],
  plasmid: ["all", "regular", "goldenbraid"],
}

const GROUP_OPTIONS_BY_ENTITY: Readonly<
  Record<CatalogEntityFilter, ReadonlyArray<CatalogGroupOption>>
> = {
  all: [],
  strain: STRAIN_GROUP_OPTIONS,
  plasmid: PLASMID_GROUP_OPTIONS,
}

const normalizeEntityFilter = (raw: string): CatalogEntityFilter =>
  pipe(
    ENTITY_VALUES,
    RAfindFirst(stringEq(raw)),
    OgetOrElse((): CatalogEntityFilter => "all"),
  )

const normalizeViewMode = (raw: string): CatalogViewMode =>
  pipe(
    VIEW_MODE_VALUES,
    RAfindFirst(stringEq(raw)),
    OgetOrElse((): CatalogViewMode => "list"),
  )

const normalizeGroupForEntity = (
  entity: CatalogEntityFilter,
  rawGroup: string,
): CatalogGroupFilter =>
  pipe(
    GROUP_VALUES_BY_ENTITY[entity],
    RAfindFirst(stringEq(rawGroup)),
    OgetOrElse((): CatalogGroupFilter => "all"),
  )

const getGroupOptionsForEntity = (
  entity: CatalogEntityFilter,
): ReadonlyArray<CatalogGroupOption> => GROUP_OPTIONS_BY_ENTITY[entity]

const applySearchInput = (nextValue: string): Endomorphism<CatalogListState> =>
  searchInputValueLens.set(nextValue)

const applyCommitQuery = (
  nextQuery: string,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      queryLens.set(Strim(nextQuery)),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyExternalQuery = (
  nextQuery: string,
): Endomorphism<CatalogListState> => {
  const clean = Strim(nextQuery)
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      searchInputValueLens.set(clean),
      queryLens.set(clean),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyClearSearchInput: Endomorphism<CatalogListState> = (state) =>
  pipe(
    state,
    searchInputValueLens.set(""),
    queryLens.set(""),
    cursorsLens.set(INITIAL_CURSORS),
  )

const applyEntityChange = (
  nextEntity: CatalogEntityFilter,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      entityLens.set(nextEntity),
      groupLens.set("all"),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyRawGroupChange = (
  rawGroup: string,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      groupLens.set(normalizeGroupForEntity(state.entity, rawGroup)),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyGroupChange = (
  nextGroup: CatalogGroupFilter,
): Endomorphism<CatalogListState> => applyRawGroupChange(nextGroup)

const applyOnlyInStockChange = (
  nextOnlyInStock: boolean,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      onlyInStockLens.set(nextOnlyInStock),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyViewModeChange = (
  nextView: CatalogViewMode,
): Endomorphism<CatalogListState> => viewLens.set(nextView)

const applyLoadStart: Endomorphism<CatalogListState> = (state) =>
  pipe(state, statusLens.set("loading"), errorMessageLens.set(Onone))

const applyLoadMoreStart: Endomorphism<CatalogListState> = (state) =>
  pipe(state, statusLens.set("loadingMore"), errorMessageLens.set(Onone))

const applyPageLoaded = (
  entries: ReadonlyArray<CatalogEntry>,
  totalCount: number,
  cursors: BrowseCursors,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      statusLens.set("ready"),
      entriesLens.set(entries),
      totalCountLens.set(totalCount),
      cursorsLens.set(cursors),
      errorMessageLens.set(Onone),
    )
  return update
}

const applyMoreLoaded = (
  moreEntries: ReadonlyArray<CatalogEntry>,
  cursors: BrowseCursors,
): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      statusLens.set("ready"),
      pipe(entriesLens, Lmodify(RAconcat(moreEntries))),
      cursorsLens.set(cursors),
      errorMessageLens.set(Onone),
    )
  return update
}

const applyLoadError = (message: string): Endomorphism<CatalogListState> => {
  const update: Endomorphism<CatalogListState> = (state) =>
    pipe(
      state,
      statusLens.set("error"),
      errorMessageLens.set(Osome(message)),
    )
  return update
}

/**
 * Hydrates catalog filter state from URL query parameters (`entity`, `group`, `in_stock`, `q`)
 * as a single composed endomorphism.
 */
const hydrateStateFromUrlParams = (
  params: URLSearchParams,
): Endomorphism<CatalogListState> =>
  foldEndomorphisms<CatalogListState>([
    fromOptionEndomorphism(OfromNullable(params.get("entity")), (raw) =>
      applyEntityChange(normalizeEntityFilter(raw)),
    ),
    fromOptionEndomorphism(
      OfromNullable(params.get("group")),
      applyRawGroupChange,
    ),
    fromOptionEndomorphism(OfromNullable(params.get("in_stock")), (raw) =>
      applyOnlyInStockChange(raw === "true"),
    ),
    fromOptionEndomorphism(OfromNullable(params.get("q")), applyExternalQuery),
  ])

const isSearchMode = (query: string, minChars: number): boolean =>
  pipe(query, Strim, minStringLength(minChars))

const hasMorePages = (state: CatalogListState, minChars: number): boolean =>
  !isSearchMode(state.query, minChars) &&
  (state.cursors.strainNextCursor > 0 || state.cursors.plasmidNextCursor > 0)

export {
  INITIAL_CATALOG_STATE,
  INITIAL_CURSORS,
  PLASMID_GROUP_OPTIONS,
  STRAIN_GROUP_OPTIONS,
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
  getGroupOptionsForEntity,
  hasMorePages,
  hydrateStateFromUrlParams,
  isSearchMode,
  normalizeEntityFilter,
  normalizeGroupForEntity,
  normalizeViewMode,
}
