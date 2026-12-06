import {
  flatMap as EflatMap,
  fromOption as EfromOption,
  type Either,
} from "fp-ts/Either"
import { flow, pipe } from "fp-ts/function"
import {
  bindTo as IdbindTo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import {
  bind as Obind,
  bindTo as ObindTo,
  filter as Ofilter,
  let as Olet,
  map as Omap,
  type Option,
} from "fp-ts/Option"
import {
  apS as RAapS,
  concat as RAconcat,
  filter as RAfilter,
  filterMap as RAfilterMap,
  isNonEmpty as RAisNonEmpty,
  map as RAmap,
  mapWithIndex as RAmapWithIndex,
  match as RAmatch,
  of as RAof,
  takeLeft as RAtakeLeft,
} from "fp-ts/ReadonlyArray"
import {
  flatMapEither as TEflatMapEither,
  type TaskEither,
} from "fp-ts/TaskEither"

import {
  readPath,
  readRecord,
  readStockEntityKind,
  readString,
  readStringOr,
  type StockEntityKind,
  type UnknownRecord,
} from "../../shared/decode"
import { formatScreamingSnakeCase, joinMiddleDot } from "../../shared/fp"
import {
  decodeGraphqlDataRoot,
  makeDecodeError,
  postGraphql,
  type GraphqlError,
} from "../../shared/graphql"
import {
  type DcrUrlConfig,
  resolveCatalogHref,
  resolveEntityHref,
} from "../../shared/url"
import {
  type CatalogFooterNavItem,
  DISPLAY_LIMIT,
  type EntityNavItem,
  type NavItem,
  type StockSuggestion,
} from "./types"

const LIST_STOCK_SUGGESTIONS_QUERY = `query ListStockSuggestions($query: String!, $limit: Int) {
  listStockSuggestions(query: $query, limit: $limit) {
    suggestions {
      id
      entity
      field
      display_text
      score
    }
    limit
    totalCount
  }
}`

type SuggestionRecordStage = Readonly<{ record: UnknownRecord }>
type SuggestionIdStage = SuggestionRecordStage & Readonly<{ id: string }>
type SuggestionEntityStage = SuggestionIdStage &
  Readonly<{ entity: StockEntityKind }>
type SuggestionTextStage = SuggestionEntityStage &
  Readonly<{ displayText: string }>
type SuggestionFieldStage = SuggestionTextStage & Readonly<{ field: string }>

const toStockSuggestion = ({
  id,
  entity,
  field,
  displayText,
}: SuggestionFieldStage): StockSuggestion => {
  const suggestion: StockSuggestion = { id, entity, field, displayText }
  return suggestion
}

const decodeSuggestionItem = (raw: unknown): Option<StockSuggestion> =>
  pipe(
    raw,
    readRecord,
    ObindTo("record"),
    Obind(
      "id",
      flow((stage: SuggestionRecordStage) => stage.record, readString("id")),
    ),
    Obind(
      "entity",
      flow(
        (stage: SuggestionIdStage) => stage.record,
        readStockEntityKind("entity"),
      ),
    ),
    Obind(
      "displayText",
      flow(
        (stage: SuggestionEntityStage) => stage.record,
        readString("display_text"),
      ),
    ),
    Olet(
      "field",
      flow(
        (stage: SuggestionTextStage) => stage.record,
        readStringOr("field", ""),
      ),
    ),
    Omap(toStockSuggestion),
  )

const decodeSuggestionsFromData = (
  dataRoot: UnknownRecord,
): Either<GraphqlError, ReadonlyArray<StockSuggestion>> =>
  pipe(
    dataRoot,
    readPath(["listStockSuggestions", "suggestions"]),
    Ofilter(Array.isArray),
    Omap(RAfilterMap(decodeSuggestionItem)),
    EfromOption(
      makeDecodeError(
        "GraphQL response is missing listStockSuggestions.suggestions.",
      ),
    ),
  )

/**
 * Decodes a raw GraphQL JSON response into validated `StockSuggestion` items.
 */
const decodeSuggestionsPayload: (
  raw: unknown,
) => Either<GraphqlError, ReadonlyArray<StockSuggestion>> = flow(
  decodeGraphqlDataRoot,
  EflatMap(decodeSuggestionsFromData),
)

/**
 * Formats an uppercase GraphQL `StockSearchFieldEnum` value for display.
 */
const formatFieldLabel = formatScreamingSnakeCase

type FetchSuggestionsParams = Readonly<{
  graphqlUrl: string
  query: string
  limit: number
  signal: AbortSignal
}>

/**
 * Fetches and decodes stock autocomplete suggestions via `POST` GraphQL.
 */
const fetchStockSuggestions = ({
  graphqlUrl,
  query,
  limit,
  signal,
}: FetchSuggestionsParams): TaskEither<
  GraphqlError,
  ReadonlyArray<StockSuggestion>
> =>
  pipe(
    postGraphql({
      graphqlUrl,
      query: LIST_STOCK_SUGGESTIONS_QUERY,
      variables: { query, limit },
      signal,
    }),
    TEflatMapEither(decodeSuggestionsFromData),
  )

type IndexedSuggestion = Readonly<{
  index: number
  suggestion: StockSuggestion
}>

type EntityNavItemInput = IndexedSuggestion &
  Readonly<{
    urlConfig: DcrUrlConfig
    showFirstDivider: boolean
  }>

const toIndexedSuggestion = (
  index: number,
  suggestion: StockSuggestion,
): IndexedSuggestion => {
  return { index, suggestion }
}

const toEntityNavItem = ({
  index,
  suggestion,
  urlConfig,
  showFirstDivider,
}: EntityNavItemInput): EntityNavItem => {
  const item: EntityNavItem = {
    kind: "entity",
    entity: suggestion.entity,
    id: suggestion.id,
    descriptor: suggestion.displayText,
    subtitle: joinMiddleDot([
      suggestion.id,
      formatFieldLabel(suggestion.field),
    ]),
    href: resolveEntityHref(urlConfig, suggestion.entity, suggestion.id),
    showTopDivider: showFirstDivider && index === 0,
  }
  return item
}

type BuildNavItemsParams = Readonly<{
  suggestions: ReadonlyArray<StockSuggestion>
  searchTerm: string
  urlConfig: DcrUrlConfig
  displayLimit?: number
}>

const isStrainSuggestion = (item: StockSuggestion): boolean =>
  item.entity === "STRAIN"

const isPlasmidSuggestion = (item: StockSuggestion): boolean =>
  item.entity === "PLASMID"

type NavBuildSeed = Readonly<{ params: BuildNavItemsParams }>
type NavBuildWithLimit = NavBuildSeed & Readonly<{ displayLimit: number }>
type NavBuildWithStrains = NavBuildWithLimit &
  Readonly<{ strainNavItems: ReadonlyArray<NavItem> }>
type NavBuildWithPlasmids = NavBuildWithStrains &
  Readonly<{ plasmidNavItems: ReadonlyArray<NavItem> }>
type NavBuildReady = NavBuildWithPlasmids &
  Readonly<{ catalogFooter: CatalogFooterNavItem }>

const buildStrainNavItems = ({
  params,
  displayLimit,
}: NavBuildWithLimit): ReadonlyArray<NavItem> =>
  pipe(
    params.suggestions,
    RAfilter(isStrainSuggestion),
    RAtakeLeft(displayLimit),
    RAmapWithIndex(toIndexedSuggestion),
    RAapS("urlConfig", RAof(params.urlConfig)),
    RAapS("showFirstDivider", RAof(false)),
    RAmap(toEntityNavItem),
  )

const buildPlasmidNavItems = ({
  params,
  displayLimit,
  strainNavItems,
}: NavBuildWithStrains): ReadonlyArray<NavItem> =>
  pipe(
    params.suggestions,
    RAfilter(isPlasmidSuggestion),
    RAtakeLeft(displayLimit),
    RAmapWithIndex(toIndexedSuggestion),
    RAapS("urlConfig", RAof(params.urlConfig)),
    RAapS("showFirstDivider", RAof(RAisNonEmpty(strainNavItems))),
    RAmap(toEntityNavItem),
  )

const buildCatalogFooter = ({
  params,
}: NavBuildWithPlasmids): CatalogFooterNavItem => {
  const footer: CatalogFooterNavItem = {
    kind: "catalogFooter",
    label: `See all search results for "${params.searchTerm}" →`,
    href: resolveCatalogHref(params.urlConfig, params.searchTerm),
  }
  return footer
}

const combineNavItems = ({
  strainNavItems,
  plasmidNavItems,
  catalogFooter,
}: NavBuildReady): ReadonlyArray<NavItem> =>
  pipe(
    strainNavItems,
    RAconcat(plasmidNavItems),
    RAmatch<ReadonlyArray<NavItem>, NavItem>(
      () => [],
      (nonEmptyItems) =>
        pipe(nonEmptyItems, RAconcat<NavItem>([catalogFooter])),
    ),
  )

/**
 * Builds the ordered selectable navigation options (`STRAIN` group, optional divider
 * before `PLASMID` group, and `"See all search results"` footer) for the dropdown.
 */
const buildNavItems: (params: BuildNavItemsParams) => ReadonlyArray<NavItem> =
  flow(
    IdbindTo("params"),
    Idlet(
      "displayLimit",
      ({ params }: NavBuildSeed) => params.displayLimit ?? DISPLAY_LIMIT,
    ),
    Idlet("strainNavItems", buildStrainNavItems),
    Idlet("plasmidNavItems", buildPlasmidNavItems),
    Idlet("catalogFooter", buildCatalogFooter),
    Idmap(combineNavItems),
  )

export {
  LIST_STOCK_SUGGESTIONS_QUERY,
  buildNavItems,
  decodeSuggestionsPayload,
  fetchStockSuggestions,
  formatFieldLabel,
}
