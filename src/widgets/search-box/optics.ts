import { pipe } from "fp-ts/function"
import { id as Lid, prop as Lprop } from "monocle-ts/Lens"

import type { SearchBoxState } from "./types"

const stateIdLens = Lid<SearchBoxState>()

const inputValueLens = pipe(stateIdLens, Lprop("inputValue"))
const searchTermLens = pipe(stateIdLens, Lprop("searchTerm"))
const isOpenLens = pipe(stateIdLens, Lprop("isOpen"))
const activeIndexLens = pipe(stateIdLens, Lprop("activeIndex"))
const statusLens = pipe(stateIdLens, Lprop("status"))
const suggestionsLens = pipe(stateIdLens, Lprop("suggestions"))
const errorMessageLens = pipe(stateIdLens, Lprop("errorMessage"))

export {
  activeIndexLens,
  errorMessageLens,
  inputValueLens,
  isOpenLens,
  searchTermLens,
  statusLens,
  suggestionsLens,
}
