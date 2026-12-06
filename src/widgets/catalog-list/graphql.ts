import {
  type Either,
  fromOption as EfromOption,
  flatMap as EflatMap,
  left as Eleft,
  right as Eright,
} from "fp-ts/Either"
import { constant, flow, pipe } from "fp-ts/function"
import {
  chain as Ochain,
  filter as Ofilter,
  fromNullable as OfromNullable,
  fromPredicate as OfromPredicate,
  getOrElse as OgetOrElse,
  map as Omap,
  none as Onone,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import {
  concat as RAconcat,
  filter as RAfilter,
  filterMap as RAfilterMap,
} from "fp-ts/ReadonlyArray"
import {
  apS as TEapS,
  Do as TEDo,
  flatMap as TEflatMap,
  flatMapEither as TEflatMapEither,
  left as TEleft,
  map as TEmap,
  right as TEright,
  tryCatch as TEtryCatch,
  type TaskEither,
} from "fp-ts/TaskEither"
import { match as Bmatch } from "fp-ts/boolean"
import {
  replace as Sreplace,
  slice as Sslice,
  toLowerCase as StoLowerCase,
  toUpperCase as StoUpperCase,
} from "fp-ts/string"

import {
  constError,
  match,
  matchConst,
  stringEq,
  type LoomError,
} from "../../shared/fp"
import {
  type DcrUrlConfig,
  resolvePlasmidHref,
  resolveStrainHref,
} from "../../shared/url"
import { INITIAL_CURSORS, isSearchMode } from "./state"
import {
  type BrowseCursors,
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
  SEARCH_FETCH_LIMIT,
  type StockEntityKind,
} from "./types"

const SEARCH_STOCKS_QUERY = `query SearchStocks($query: String!, $limit: Int, $entity: StockEntityType) {
  searchStocks(query: $query, limit: $limit, entity: $entity) {
    results {
      id
      entity
      field
      display_text
      score
      summary
      stock_label
      in_stock
      stock_type
    }
    limit
    totalCount
  }
}`

const STRAIN_LIST_QUERY = `query StrainList($cursor: Int!, $limit: Int!, $filter: StrainListFilter) {
  listStrains(cursor: $cursor, limit: $limit, filter: $filter) {
    nextCursor
    totalCount
    strains {
      id
      label
      summary
      in_stock
    }
  }
}`

const PLASMID_LIST_QUERY = `query PlasmidListFilter($cursor: Int!, $limit: Int!, $filter: PlasmidListFilter) {
  listPlasmids(cursor: $cursor, limit: $limit, filter: $filter) {
    nextCursor
    totalCount
    plasmids {
      id
      name
      summary
      in_stock
    }
  }
}`

type UnknownRecord = Readonly<Record<string, unknown>>
type CatalogFetchError = LoomError<
  "NetworkError" | "HttpError" | "GraphqlError" | "DecodeError"
>
type CatalogPagePayload = Readonly<{
  entries: ReadonlyArray<CatalogEntry>
  totalCount: number
  cursors: BrowseCursors
}>
type BrowseStreamResult = Readonly<{
  entries: ReadonlyArray<CatalogEntry>
  nextCursor: number
  totalCount: number
}>

const EMPTY_STREAM_RESULT: BrowseStreamResult = {
  entries: [],
  nextCursor: 0,
  totalCount: 0,
}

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

const readNumber = (key: string): ((record: UnknownRecord) => Option<number>) =>
  flow(
    readProperty(key),
    Ofilter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value),
    ),
  )

const readBoolean = (
  key: string,
): ((record: UnknownRecord) => Option<boolean>) =>
  flow(
    readProperty(key),
    Ofilter((value): value is boolean => typeof value === "boolean"),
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

const readNumberWithFallback = (
  key: string,
  fallback: number,
): ((record: UnknownRecord) => number) => {
  const extract = (record: UnknownRecord): number =>
    pipe(record, readNumber(key), OgetOrElse(constant(fallback)))
  return extract
}

const readBooleanWithFallback = (
  key: string,
  fallback: boolean,
): ((record: UnknownRecord) => boolean) => {
  const extract = (record: UnknownRecord): boolean =>
    pipe(record, readBoolean(key), OgetOrElse(constant(fallback)))
  return extract
}

const formatCatalogFieldLabel = (rawField: string): string =>
  pipe(
    rawField,
    StoLowerCase,
    Sreplace(/_/g, " "),
    (lower) =>
      `${pipe(lower, Sslice(0, 1), StoUpperCase)}${pipe(lower, Sslice(1, lower.length))}`,
  )

const shouldShowMatchValue = (rawField: string): boolean =>
  rawField !== "SUMMARY" && rawField !== "PUBLIC_NOTE"

const resolveEntryHref = (
  urlConfig: DcrUrlConfig,
  entity: StockEntityKind,
  id: string,
): string =>
  pipe(
    entity === "STRAIN",
    Bmatch(
      () => resolvePlasmidHref(urlConfig, id),
      () => resolveStrainHref(urlConfig, id),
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

const decodeGraphqlDataRoot = (
  raw: unknown,
): Either<LoomError<"GraphqlError" | "DecodeError">, UnknownRecord> =>
  pipe(
    raw,
    readRecord,
    EfromOption(() =>
      constError(
        "DecodeError",
        "Expected a JSON object from GraphQL API.",
      )(raw),
    ),
    EflatMap((record) =>
      pipe(
        record,
        decodeGraphqlErrorMessage,
        Omap((message) =>
          Eleft<LoomError<"GraphqlError" | "DecodeError">, UnknownRecord>({
            type: "GraphqlError",
            message,
          }),
        ),
        OgetOrElse(
          (): Either<LoomError<"GraphqlError" | "DecodeError">, UnknownRecord> =>
            pipe(
              record,
              readProperty("data"),
              Ochain(readRecord),
              EfromOption(() =>
                constError(
                  "DecodeError",
                  "GraphQL response is missing a data object.",
                )(record),
              ),
            ),
        ),
      ),
    ),
  )

const decodeSearchEntry = (
  urlConfig: DcrUrlConfig,
): ((raw: unknown) => Option<CatalogEntry>) => {
  const decode = (raw: unknown): Option<CatalogEntry> =>
    pipe(
      raw,
      readRecord,
      Ochain((record) =>
        pipe(
          readString("id")(record),
          Ochain((id) =>
            pipe(
              readEntityKind("entity")(record),
              Omap((entity) => {
                const field = readStringWithFallback("field", "")(record)
                const title = readStringWithFallback("stock_label", id)(record)
                const displayText = readStringWithFallback(
                  "display_text",
                  "",
                )(record)
                const entry: CatalogEntry = {
                  id,
                  entity,
                  title,
                  summary: readStringWithFallback("summary", "")(record),
                  inStock: readBooleanWithFallback("in_stock", false)(record),
                  stockType: readStringWithFallback(
                    "stock_type",
                    "regular",
                  )(record),
                  href: resolveEntryHref(urlConfig, entity, id),
                  match: Osome({
                    field,
                    fieldLabel: formatCatalogFieldLabel(field),
                    displayText,
                    showValue: shouldShowMatchValue(field),
                    score: readNumberWithFallback("score", 0)(record),
                  }),
                }
                return entry
              }),
            ),
          ),
        ),
      ),
    )
  return decode
}

const decodeBrowseEntry = (
  entity: StockEntityKind,
  titleKey: "label" | "name",
  urlConfig: DcrUrlConfig,
): ((raw: unknown) => Option<CatalogEntry>) => {
  const decode = (raw: unknown): Option<CatalogEntry> =>
    pipe(
      raw,
      readRecord,
      Ochain((record) =>
        pipe(
          readString("id")(record),
          Omap((id) => {
            const entry: CatalogEntry = {
              id,
              entity,
              title: readStringWithFallback(titleKey, id)(record),
              summary: readStringWithFallback("summary", "")(record),
              inStock: readBooleanWithFallback("in_stock", false)(record),
              stockType: "regular",
              href: resolveEntryHref(urlConfig, entity, id),
              match: Onone,
            }
            return entry
          }),
        ),
      ),
    )
  return decode
}

const decodeSearchStocksPayload = (
  urlConfig: DcrUrlConfig,
): ((
  dataRoot: UnknownRecord,
) => Either<LoomError<"DecodeError">, ReadonlyArray<CatalogEntry>>) => {
  const decode = (
    dataRoot: UnknownRecord,
  ): Either<LoomError<"DecodeError">, ReadonlyArray<CatalogEntry>> =>
    pipe(
      dataRoot,
      readProperty("searchStocks"),
      Ochain(readRecord),
      Ochain(readProperty("results")),
      Ofilter(Array.isArray),
      Omap(RAfilterMap(decodeSearchEntry(urlConfig))),
      EfromOption(() =>
        constError(
          "DecodeError",
          "GraphQL response is missing searchStocks.results.",
        )(dataRoot),
      ),
    )
  return decode
}

const decodeBrowseListPayload = (
  rootKey: "listStrains" | "listPlasmids",
  itemsKey: "strains" | "plasmids",
  entity: StockEntityKind,
  titleKey: "label" | "name",
  urlConfig: DcrUrlConfig,
): ((
  dataRoot: UnknownRecord,
) => Either<LoomError<"DecodeError">, BrowseStreamResult>) => {
  const decode = (
    dataRoot: UnknownRecord,
  ): Either<LoomError<"DecodeError">, BrowseStreamResult> =>
    pipe(
      dataRoot,
      readProperty(rootKey),
      Ochain(readRecord),
      Ochain((listRecord) =>
        pipe(
          listRecord,
          readProperty(itemsKey),
          Ofilter(Array.isArray),
          Omap(
            (items): BrowseStreamResult => ({
              entries: pipe(
                items,
                RAfilterMap(decodeBrowseEntry(entity, titleKey, urlConfig)),
              ),
              nextCursor: readNumberWithFallback("nextCursor", 0)(listRecord),
              totalCount: readNumberWithFallback("totalCount", 0)(listRecord),
            }),
          ),
        ),
      ),
      EfromOption(() =>
        constError(
          "DecodeError",
          `GraphQL response is missing ${rootKey}.${itemsKey}.`,
        )(dataRoot),
      ),
    )
  return decode
}

const toFetchError = (reason: unknown): LoomError<"NetworkError"> => {
  const isAbort = reason instanceof DOMException && reason.name === "AbortError"
  return pipe(
    isAbort,
    Bmatch(
      (): LoomError<"NetworkError"> => {
        const errorValue: LoomError<"NetworkError"> = {
          type: "NetworkError",
          message: "Unable to load catalog entries right now.",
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

const postGraphql = (
  graphqlUrl: string,
  query: string,
  variables: UnknownRecord,
  signal: AbortSignal,
): TaskEither<CatalogFetchError, UnknownRecord> =>
  pipe(
    TEtryCatch(
      () =>
        fetch(graphqlUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, variables }),
          signal,
        }),
      toFetchError,
    ),
    TEflatMap((response) =>
      pipe(
        response.ok,
        Bmatch(
          () =>
            TEleft<CatalogFetchError, Response>({
              type: "HttpError",
              message: `GraphQL HTTP ${response.status}`,
            }),
          () => TEright(response),
        ),
      ),
    ),
    TEflatMap((response) =>
      TEtryCatch(
        () => response.json(),
        constError("DecodeError", "Invalid JSON returned by GraphQL server."),
      ),
    ),
    TEflatMapEither((json) => Eright<never, unknown>(json)),
    TEflatMapEither(decodeGraphqlDataRoot),
  )

const toGraphqlStrainType = (group: CatalogGroupFilter): string =>
  pipe(
    group,
    match<CatalogGroupFilter, string>("ALL", [
      matchConst(stringEq("regular"), "REGULAR"),
      matchConst(stringEq("gwdi"), "GWDI"),
      matchConst(stringEq("bacterial"), "BACTERIAL"),
    ]),
  )

const toGraphqlPlasmidType = (group: CatalogGroupFilter): string =>
  pipe(
    group,
    match<CatalogGroupFilter, string>("ALL", [
      matchConst(stringEq("regular"), "REGULAR"),
      matchConst(stringEq("goldenbraid"), "GOLDEN_BRAID"),
    ]),
  )

const buildStrainFilter = (
  group: CatalogGroupFilter,
  onlyInStock: boolean,
): UnknownRecord => {
  const strainType = toGraphqlStrainType(group)
  return pipe(
    onlyInStock,
    Bmatch<UnknownRecord>(
      () => ({ strain_type: strainType }),
      () => ({ strain_type: strainType, in_stock: true }),
    ),
  )
}

const buildPlasmidFilter = (
  group: CatalogGroupFilter,
  onlyInStock: boolean,
): UnknownRecord => {
  const plasmidType = toGraphqlPlasmidType(group)
  return pipe(
    onlyInStock,
    Bmatch<UnknownRecord>(
      () => ({ plasmid_type: plasmidType }),
      () => ({ plasmid_type: plasmidType, in_stock: true }),
    ),
  )
}

const buildSearchVariables = (
  query: string,
  entity: CatalogEntityFilter,
): UnknownRecord =>
  pipe(
    entity,
    match<CatalogEntityFilter, UnknownRecord>(
      { query, limit: SEARCH_FETCH_LIMIT },
      [
        matchConst(stringEq("strain"), {
          query,
          limit: SEARCH_FETCH_LIMIT,
          entity: "STRAIN",
        }),
        matchConst(stringEq("plasmid"), {
          query,
          limit: SEARCH_FETCH_LIMIT,
          entity: "PLASMID",
        }),
      ],
    ),
  )

const filterInStockEntries = (
  onlyInStock: boolean,
): ((entries: ReadonlyArray<CatalogEntry>) => ReadonlyArray<CatalogEntry>) =>
  pipe(
    onlyInStock,
    Bmatch(
      () => (entries: ReadonlyArray<CatalogEntry>) => entries,
      () => RAfilter((entry: CatalogEntry) => entry.inStock),
    ),
  )

const filterSearchEntries = (
  group: CatalogGroupFilter,
  onlyInStock: boolean,
): ((entries: ReadonlyArray<CatalogEntry>) => ReadonlyArray<CatalogEntry>) =>
  flow(
    pipe(
      group === "all",
      Bmatch(
        () => RAfilter((entry: CatalogEntry) => entry.stockType === group),
        () => (entries: ReadonlyArray<CatalogEntry>) => entries,
      ),
    ),
    filterInStockEntries(onlyInStock),
  )

type FetchCatalogPageParams = Readonly<{
  graphqlUrl: string
  urlConfig: DcrUrlConfig
  query: string
  minChars: number
  entity: CatalogEntityFilter
  group: CatalogGroupFilter
  onlyInStock: boolean
  pageSize: number
  cursors: BrowseCursors
  isLoadMore: boolean
  signal: AbortSignal
}>

const fetchStrainStream = (
  params: FetchCatalogPageParams,
  cursor: number,
  limit: number,
): TaskEither<CatalogFetchError, BrowseStreamResult> =>
  pipe(
    postGraphql(
      params.graphqlUrl,
      STRAIN_LIST_QUERY,
      {
        cursor,
        limit,
        filter: buildStrainFilter(params.group, params.onlyInStock),
      },
      params.signal,
    ),
    TEflatMapEither(
      decodeBrowseListPayload(
        "listStrains",
        "strains",
        "STRAIN",
        "label",
        params.urlConfig,
      ),
    ),
    TEmap((stream): BrowseStreamResult => {
      const filtered: BrowseStreamResult = {
        entries: filterInStockEntries(params.onlyInStock)(stream.entries),
        nextCursor: stream.nextCursor,
        totalCount: stream.totalCount,
      }
      return filtered
    }),
  )

const fetchPlasmidStream = (
  params: FetchCatalogPageParams,
  cursor: number,
  limit: number,
): TaskEither<CatalogFetchError, BrowseStreamResult> =>
  pipe(
    postGraphql(
      params.graphqlUrl,
      PLASMID_LIST_QUERY,
      {
        cursor,
        limit,
        filter: buildPlasmidFilter(params.group, params.onlyInStock),
      },
      params.signal,
    ),
    TEflatMapEither(
      decodeBrowseListPayload(
        "listPlasmids",
        "plasmids",
        "PLASMID",
        "name",
        params.urlConfig,
      ),
    ),
    TEmap((stream): BrowseStreamResult => {
      const filtered: BrowseStreamResult = {
        entries: filterInStockEntries(params.onlyInStock)(stream.entries),
        nextCursor: stream.nextCursor,
        totalCount: stream.totalCount,
      }
      return filtered
    }),
  )

const fetchBrowsePage = (
  params: FetchCatalogPageParams,
): TaskEither<CatalogFetchError, CatalogPagePayload> => {
  const strainCursor = pipe(
    params.isLoadMore,
    Bmatch(
      () => 0,
      () => params.cursors.strainNextCursor,
    ),
  )
  const plasmidCursor = pipe(
    params.isLoadMore,
    Bmatch(
      () => 0,
      () => params.cursors.plasmidNextCursor,
    ),
  )

  return pipe(
    params.entity,
    match<
      CatalogEntityFilter,
      TaskEither<CatalogFetchError, CatalogPagePayload>
    >(
      pipe(
        TEDo,
        TEapS(
          "strains",
          pipe(
            !params.isLoadMore || strainCursor > 0,
            Bmatch(
              () => TEright<CatalogFetchError, BrowseStreamResult>(EMPTY_STREAM_RESULT),
              () =>
                fetchStrainStream(
                  params,
                  strainCursor,
                  Math.max(1, Math.ceil(params.pageSize / 2)),
                ),
            ),
          ),
        ),
        TEapS(
          "plasmids",
          pipe(
            !params.isLoadMore || plasmidCursor > 0,
            Bmatch(
              () => TEright<CatalogFetchError, BrowseStreamResult>(EMPTY_STREAM_RESULT),
              () =>
                fetchPlasmidStream(
                  params,
                  plasmidCursor,
                  Math.max(1, Math.ceil(params.pageSize / 2)),
                ),
            ),
          ),
        ),
        TEmap(({ strains, plasmids }): CatalogPagePayload => {
          const payload: CatalogPagePayload = {
            entries: pipe(strains.entries, RAconcat(plasmids.entries)),
            totalCount: strains.totalCount + plasmids.totalCount,
            cursors: {
              strainNextCursor: strains.nextCursor,
              plasmidNextCursor: plasmids.nextCursor,
            },
          }
          return payload
        }),
      ),
      [
        matchConst(
          stringEq("strain"),
          pipe(
            fetchStrainStream(params, strainCursor, params.pageSize),
            TEmap((stream): CatalogPagePayload => {
              const payload: CatalogPagePayload = {
                entries: stream.entries,
                totalCount: stream.totalCount,
                cursors: {
                  strainNextCursor: stream.nextCursor,
                  plasmidNextCursor: 0,
                },
              }
              return payload
            }),
          ),
        ),
        matchConst(
          stringEq("plasmid"),
          pipe(
            fetchPlasmidStream(params, plasmidCursor, params.pageSize),
            TEmap((stream): CatalogPagePayload => {
              const payload: CatalogPagePayload = {
                entries: stream.entries,
                totalCount: stream.totalCount,
                cursors: {
                  strainNextCursor: 0,
                  plasmidNextCursor: stream.nextCursor,
                },
              }
              return payload
            }),
          ),
        ),
      ],
    ),
  )
}

/**
 * Fetches either a full-text `searchStocks` result set (when `query` meets `minChars`)
 * or a cursor-paginated `listStrains` / `listPlasmids` browse page.
 */
const fetchCatalogPage = (
  params: FetchCatalogPageParams,
): TaskEither<CatalogFetchError, CatalogPagePayload> =>
  pipe(
    isSearchMode(params.query, params.minChars),
    Bmatch(
      () => fetchBrowsePage(params),
      () =>
        pipe(
          postGraphql(
            params.graphqlUrl,
            SEARCH_STOCKS_QUERY,
            buildSearchVariables(params.query, params.entity),
            params.signal,
          ),
          TEflatMapEither(decodeSearchStocksPayload(params.urlConfig)),
          TEmap((entries): CatalogPagePayload => {
            const filtered = filterSearchEntries(
              params.group,
              params.onlyInStock,
            )(entries)
            const payload: CatalogPagePayload = {
              entries: filtered,
              totalCount: filtered.length,
              cursors: INITIAL_CURSORS,
            }
            return payload
          }),
        ),
    ),
  )

export {
  PLASMID_LIST_QUERY,
  SEARCH_STOCKS_QUERY,
  STRAIN_LIST_QUERY,
  fetchCatalogPage,
  formatCatalogFieldLabel,
}
export type { CatalogFetchError, CatalogPagePayload, FetchCatalogPageParams }
