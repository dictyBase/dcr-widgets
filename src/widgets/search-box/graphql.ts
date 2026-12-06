import {
  flatMap as EflatMap,
  fromOption as EfromOption,
  type Either,
} from "fp-ts/Either"
import { flow, pipe } from "fp-ts/function"
import {
  bind as Obind,
  bindTo as ObindTo,
  filter as Ofilter,
  let as Olet,
  map as Omap,
  type Option,
} from "fp-ts/Option"
import {
  concat as RAconcat,
  filter as RAfilter,
  filterMap as RAfilterMap,
  isNonEmpty as RAisNonEmpty,
  mapWithIndex as RAmapWithIndex,
  match as RAmatch,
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

const toEntityNavItem = (
  urlConfig: DcrUrlConfig,
  showFirstDivider: boolean,
): ((index: number, suggestion: StockSuggestion) => EntityNavItem) => {
  const mapItem = (
    index: number,
    suggestion: StockSuggestion,
  ): EntityNavItem => {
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
  return mapItem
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

/**
 * Builds the ordered selectable navigation options (`STRAIN` group, optional divider
 * before `PLASMID` group, and `"See all search results"` footer) for the dropdown.
 */
const buildNavItems = ({
  suggestions,
  searchTerm,
  urlConfig,
  displayLimit = DISPLAY_LIMIT,
}: BuildNavItemsParams): ReadonlyArray<NavItem> => {
  const strainNavItems: ReadonlyArray<NavItem> = pipe(
    suggestions,
    RAfilter(isStrainSuggestion),
    RAtakeLeft(displayLimit),
    RAmapWithIndex(toEntityNavItem(urlConfig, false)),
  )
  const plasmidNavItems: ReadonlyArray<NavItem> = pipe(
    suggestions,
    RAfilter(isPlasmidSuggestion),
    RAtakeLeft(displayLimit),
    RAmapWithIndex(toEntityNavItem(urlConfig, RAisNonEmpty(strainNavItems))),
  )
  const catalogFooter: CatalogFooterNavItem = {
    kind: "catalogFooter",
    label: `See all search results for "${searchTerm}" →`,
    href: resolveCatalogHref(urlConfig, searchTerm),
  }

  return pipe(
    strainNavItems,
    RAconcat(plasmidNavItems),
    RAmatch<ReadonlyArray<NavItem>, NavItem>(
      () => [],
      (nonEmptyItems) =>
        pipe(nonEmptyItems, RAconcat<NavItem>([catalogFooter])),
    ),
  )
}

export {
  LIST_STOCK_SUGGESTIONS_QUERY,
  buildNavItems,
  decodeSuggestionsPayload,
  fetchStockSuggestions,
  formatFieldLabel,
}
