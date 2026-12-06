import { pipe } from "fp-ts/function"
import { none as Onone, some as Osome } from "fp-ts/Option"
import { concat as RAconcat, elem as RAelem } from "fp-ts/ReadonlyArray"
import { match as Bmatch } from "fp-ts/boolean"
import { Eq as SEq, trim as Strim } from "fp-ts/string"

import {
  match,
  matchConst,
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

const STRAIN_GROUP_VALUES: ReadonlyArray<string> = [
  "all",
  "regular",
  "gwdi",
  "bacterial",
]

const PLASMID_GROUP_VALUES: ReadonlyArray<string> = [
  "all",
  "regular",
  "goldenbraid",
]

const normalizeEntityFilter = (raw: string): CatalogEntityFilter =>
  pipe(
    raw,
    match<string, CatalogEntityFilter>("all", [
      matchConst(stringEq("strain"), "strain"),
      matchConst(stringEq("plasmid"), "plasmid"),
      matchConst(stringEq("all"), "all"),
    ]),
  )

const normalizeViewMode = (raw: string): CatalogViewMode =>
  pipe(
    raw,
    match<string, CatalogViewMode>("list", [
      matchConst(stringEq("table"), "table"),
      matchConst(stringEq("list"), "list"),
    ]),
  )

const normalizeGroupForEntity = (
  entity: CatalogEntityFilter,
  rawGroup: string,
): CatalogGroupFilter =>
  pipe(
    entity,
    match<CatalogEntityFilter, CatalogGroupFilter>("all", [
      matchConst(
        stringEq("strain"),
        pipe(
          RAelem(SEq)(rawGroup)(STRAIN_GROUP_VALUES),
          Bmatch(
            () => "all" as CatalogGroupFilter,
            () => rawGroup as CatalogGroupFilter,
          ),
        ),
      ),
      matchConst(
        stringEq("plasmid"),
        pipe(
          RAelem(SEq)(rawGroup)(PLASMID_GROUP_VALUES),
          Bmatch(
            () => "all" as CatalogGroupFilter,
            () => rawGroup as CatalogGroupFilter,
          ),
        ),
      ),
    ]),
  )

const getGroupOptionsForEntity = (
  entity: CatalogEntityFilter,
): ReadonlyArray<CatalogGroupOption> =>
  pipe(
    entity,
    match<CatalogEntityFilter, ReadonlyArray<CatalogGroupOption>>([], [
      matchConst(stringEq("strain"), STRAIN_GROUP_OPTIONS),
      matchConst(stringEq("plasmid"), PLASMID_GROUP_OPTIONS),
    ]),
  )

const applySearchInput = (
  nextValue: string,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(state, searchInputValueLens.set(nextValue))
  return update
}

const applyCommitQuery = (
  nextQuery: string,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(state, queryLens.set(Strim(nextQuery)), cursorsLens.set(INITIAL_CURSORS))
  return update
}

const applyExternalQuery = (
  nextQuery: string,
): ((state: CatalogListState) => CatalogListState) => {
  const clean = Strim(nextQuery)
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      searchInputValueLens.set(clean),
      queryLens.set(clean),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyClearSearchInput = (state: CatalogListState): CatalogListState =>
  pipe(
    state,
    searchInputValueLens.set(""),
    queryLens.set(""),
    cursorsLens.set(INITIAL_CURSORS),
  )

const applyEntityChange = (
  nextEntity: CatalogEntityFilter,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      entityLens.set(nextEntity),
      groupLens.set("all"),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyGroupChange = (
  nextGroup: CatalogGroupFilter,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      groupLens.set(normalizeGroupForEntity(state.entity, nextGroup)),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyOnlyInStockChange = (
  nextOnlyInStock: boolean,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      onlyInStockLens.set(nextOnlyInStock),
      cursorsLens.set(INITIAL_CURSORS),
    )
  return update
}

const applyViewModeChange = (
  nextView: CatalogViewMode,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(state, viewLens.set(nextView))
  return update
}

const applyLoadStart = (state: CatalogListState): CatalogListState =>
  pipe(state, statusLens.set("loading"), errorMessageLens.set(Onone))

const applyLoadMoreStart = (state: CatalogListState): CatalogListState =>
  pipe(state, statusLens.set("loadingMore"), errorMessageLens.set(Onone))

const applyPageLoaded = (
  entries: ReadonlyArray<CatalogEntry>,
  totalCount: number,
  cursors: BrowseCursors,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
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
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      statusLens.set("ready"),
      entriesLens.set(pipe(state.entries, RAconcat(moreEntries))),
      cursorsLens.set(cursors),
      errorMessageLens.set(Onone),
    )
  return update
}

const applyLoadError = (
  message: string,
): ((state: CatalogListState) => CatalogListState) => {
  const update = (state: CatalogListState): CatalogListState =>
    pipe(
      state,
      statusLens.set("error"),
      errorMessageLens.set(Osome(message)),
    )
  return update
}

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
  isSearchMode,
  normalizeEntityFilter,
  normalizeGroupForEntity,
  normalizeViewMode,
}
