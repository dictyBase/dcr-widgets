import { pipe } from "fp-ts/function"
import { id as Lid, prop as Lprop } from "monocle-ts/Lens"

import type { CatalogListState } from "./types"

const catalogStateIdLens = Lid<CatalogListState>()

const searchInputValueLens = pipe(
  catalogStateIdLens,
  Lprop("searchInputValue"),
)
const queryLens = pipe(catalogStateIdLens, Lprop("query"))
const entityLens = pipe(catalogStateIdLens, Lprop("entity"))
const groupLens = pipe(catalogStateIdLens, Lprop("group"))
const onlyInStockLens = pipe(catalogStateIdLens, Lprop("onlyInStock"))
const viewLens = pipe(catalogStateIdLens, Lprop("view"))
const statusLens = pipe(catalogStateIdLens, Lprop("status"))
const entriesLens = pipe(catalogStateIdLens, Lprop("entries"))
const totalCountLens = pipe(catalogStateIdLens, Lprop("totalCount"))
const cursorsLens = pipe(catalogStateIdLens, Lprop("cursors"))
const errorMessageLens = pipe(catalogStateIdLens, Lprop("errorMessage"))

export {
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
}
