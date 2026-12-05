import { type Either, left as Eleft, right as Eright } from "fp-ts/Either"
import * as E from "fp-ts/Either"
import { constant, flow, pipe } from "fp-ts/function"
import {
  chain as Ochain,
  filter as Ofilter,
  fromNullable as OfromNullable,
  fromPredicate as OfromPredicate,
  getOrElse as OgetOrElse,
  map as Omap,
  type Option,
} from "fp-ts/Option"
import {
  concat as RAconcat,
  filter as RAfilter,
  filterMap as RAfilterMap,
  isNonEmpty as RAisNonEmpty,
  mapWithIndex as RAmapWithIndex,
  takeLeft as RAtakeLeft,
} from "fp-ts/ReadonlyArray"
import * as TE from "fp-ts/TaskEither"
import { match as Bmatch } from "fp-ts/boolean"
import {
  replace as Sreplace,
  slice as Sslice,
  toLowerCase as StoLowerCase,
  toUpperCase as StoUpperCase,
} from "fp-ts/string"

import {
  constError,
  joinMiddleDot,
  type LoomError,
} from "../../shared/fp"
import {
  type DcrUrlConfig,
  resolveCatalogHref,
  resolvePlasmidHref,
  resolveStrainHref,
} from "../../shared/url"
import {
  type CatalogFooterNavItem,
  DISPLAY_LIMIT,
  type EntityNavItem,
  type NavItem,
  type StockEntityKind,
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

type UnknownRecord = Readonly<Record<string, unknown>>

const isPlainRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const readRecord = (value: unknown): Option<UnknownRecord> =>
  OfromPredicate(isPlainRecord)(value)

const readProperty = (
  key: string,
): ((record: UnknownRecord) => Option<unknown>) => {
  const extract = (record: UnknownRecord): Option<unknown> =>
    OfromNullable(record[key])
  return extract
}

const readString = (key: string): ((record: UnknownRecord) => Option<string>) =>
  flow(
    readProperty(key),
    Ofilter((value): value is string => typeof value === "string"),
  )

const readEntityKind = (
  key: string,
): ((record: UnknownRecord) => Option<StockEntityKind>) =>
  flow(
    readString(key),
    Ofilter(
      (value): value is StockEntityKind =>
        value === "STRAIN" || value === "PLASMID",
    ),
  )

const readStringWithFallback = (
  key: string,
  fallback: string,
): ((record: UnknownRecord) => string) => {
  const extract = (record: UnknownRecord): string =>
    pipe(record, readString(key), OgetOrElse(constant(fallback)))
  return extract
}

const decodeSuggestionItem = (raw: unknown): Option<StockSuggestion> =>
  pipe(
    raw,
    readRecord,
    Ochain((record) =>
      pipe(
        readString("id")(record),
        Ochain((id) =>
          pipe(
            readEntityKind("entity")(record),
            Ochain((entity) =>
              pipe(
                readString("display_text")(record),
                Omap((displayText) => {
                  const suggestion: StockSuggestion = {
                    id,
                    entity,
                    field: readStringWithFallback("field", "")(record),
                    displayText,
                  }
                  return suggestion
                }),
              ),
            ),
          ),
        ),
      ),
    ),
  )

const decodeGraphqlErrorMessage = (record: UnknownRecord): Option<string> =>
  pipe(
    record,
    readProperty("errors"),
    Ofilter(Array.isArray),
    Ochain((errors) => OfromNullable(errors.at(0))),
    Ochain(readRecord),
    Ochain(readString("message")),
  )

const decodeSuggestionsArray = (
  record: UnknownRecord,
): Either<LoomError<"DecodeError">, ReadonlyArray<StockSuggestion>> =>
  pipe(
    record,
    readProperty("data"),
    Ochain(readRecord),
    Ochain(readProperty("listStockSuggestions")),
    Ochain(readRecord),
    Ochain(readProperty("suggestions")),
    Ofilter(Array.isArray),
    Omap(RAfilterMap(decodeSuggestionItem)),
    E.fromOption(() =>
      constError(
        "DecodeError",
        "GraphQL response is missing listStockSuggestions.suggestions.",
      )(record),
    ),
  )

/**
 * Decodes a raw GraphQL JSON response into validated `StockSuggestion` items.
 */
const decodeSuggestionsPayload = (
  raw: unknown,
): Either<
  LoomError<"GraphqlError" | "DecodeError">,
  ReadonlyArray<StockSuggestion>
> =>
  pipe(
    raw,
    readRecord,
    E.fromOption(() =>
      constError(
        "DecodeError",
        "Expected a JSON object from GraphQL API.",
      )(raw),
    ),
    E.flatMap((record) =>
      pipe(
        record,
        decodeGraphqlErrorMessage,
        Omap((message) =>
          Eleft<
            LoomError<"GraphqlError" | "DecodeError">,
            ReadonlyArray<StockSuggestion>
          >({
            type: "GraphqlError",
            message,
          }),
        ),
        OgetOrElse(
          (): Either<
            LoomError<"GraphqlError" | "DecodeError">,
            ReadonlyArray<StockSuggestion>
          > => decodeSuggestionsArray(record),
        ),
      ),
    ),
  )

/**
 * Formats an uppercase GraphQL `StockSearchFieldEnum` value for display.
 */
const formatFieldLabel = (rawField: string): string =>
  pipe(
    rawField,
    StoLowerCase,
    Sreplace(/_/g, " "),
    (lower) =>
      `${pipe(lower, Sslice(0, 1), StoUpperCase)}${pipe(lower, Sslice(1, lower.length))}`,
  )

type FetchSuggestionsParams = Readonly<{
  graphqlUrl: string
  query: string
  limit: number
  signal: AbortSignal
}>

const toFetchError = (reason: unknown): LoomError<"NetworkError"> => {
  const isAbort = reason instanceof DOMException && reason.name === "AbortError"
  return pipe(
    isAbort,
    Bmatch(
      (): LoomError<"NetworkError"> => {
        const errorValue: LoomError<"NetworkError"> = {
          type: "NetworkError",
          message: "Live suggestions unavailable.",
        }
        return errorValue
      },
      (): LoomError<"NetworkError"> => {
        const errorValue: LoomError<"NetworkError"> = {
          type: "NetworkError",
          message: "Request aborted.",
        }
        return errorValue
      },
    ),
  )
}

/**
 * Fetches and decodes stock autocomplete suggestions via `POST` GraphQL.
 */
const fetchStockSuggestions = ({
  graphqlUrl,
  query,
  limit,
  signal,
}: FetchSuggestionsParams): TE.TaskEither<
  LoomError<"NetworkError" | "HttpError" | "GraphqlError" | "DecodeError">,
  ReadonlyArray<StockSuggestion>
> =>
  pipe(
    TE.tryCatch(
      () =>
        fetch(graphqlUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: LIST_STOCK_SUGGESTIONS_QUERY,
            variables: { query, limit },
          }),
          signal,
        }),
      toFetchError,
    ),
    TE.flatMap((response) =>
      pipe(
        response.ok,
        Bmatch(
          () =>
            TE.left<
              LoomError<
                "NetworkError" | "HttpError" | "GraphqlError" | "DecodeError"
              >,
              Response
            >({
              type: "HttpError",
              message: `GraphQL HTTP ${response.status}`,
            }),
          () => TE.right(response),
        ),
      ),
    ),
    TE.flatMap((response) =>
      TE.tryCatch(
        () => response.json(),
        constError("DecodeError", "Invalid JSON returned by GraphQL server."),
      ),
    ),
    TE.flatMapEither((json) => Eright<never, unknown>(json)),
    TE.flatMapEither(decodeSuggestionsPayload),
  )

const toEntityNavItem = (
  urlConfig: DcrUrlConfig,
  showFirstDivider: boolean,
): ((index: number, suggestion: StockSuggestion) => EntityNavItem) => {
  const mapItem = (
    index: number,
    suggestion: StockSuggestion,
  ): EntityNavItem => {
    const href = pipe(
      suggestion.entity === "STRAIN",
      Bmatch(
        () => resolvePlasmidHref(urlConfig, suggestion.id),
        () => resolveStrainHref(urlConfig, suggestion.id),
      ),
    )
    const item: EntityNavItem = {
      kind: "entity",
      entity: suggestion.entity,
      id: suggestion.id,
      descriptor: suggestion.displayText,
      subtitle: joinMiddleDot([suggestion.id, formatFieldLabel(suggestion.field)]),
      href,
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
  const strainSlice = pipe(
    suggestions,
    RAfilter((item) => item.entity === "STRAIN"),
    RAtakeLeft(displayLimit),
  )
  const plasmidSlice = pipe(
    suggestions,
    RAfilter((item) => item.entity === "PLASMID"),
    RAtakeLeft(displayLimit),
  )
  const strainNavItems: ReadonlyArray<NavItem> = pipe(
    strainSlice,
    RAmapWithIndex(toEntityNavItem(urlConfig, false)),
  )
  const plasmidNavItems: ReadonlyArray<NavItem> = pipe(
    plasmidSlice,
    RAmapWithIndex(toEntityNavItem(urlConfig, RAisNonEmpty(strainNavItems))),
  )
  const entityItems: ReadonlyArray<NavItem> = pipe(
    strainNavItems,
    RAconcat(plasmidNavItems),
  )
  const catalogFooter: CatalogFooterNavItem = {
    kind: "catalogFooter",
    label: `See all search results for "${searchTerm}" →`,
    href: resolveCatalogHref(urlConfig, searchTerm),
  }
  return pipe(
    RAisNonEmpty(entityItems),
    Bmatch(
      (): ReadonlyArray<NavItem> => [],
      (): ReadonlyArray<NavItem> =>
        pipe(entityItems, RAconcat<NavItem>([catalogFooter])),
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
