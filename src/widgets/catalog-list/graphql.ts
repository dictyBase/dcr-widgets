import { match as Bmatch } from "fp-ts/boolean"
import { fromOption as EfromOption, type Either } from "fp-ts/Either"
import { flow, identity, pipe } from "fp-ts/function"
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
  flatMapEither as TEflatMapEither,
  map as TEmap,
  right as TEright,
  type TaskEither,
} from "fp-ts/TaskEither"

import {
  isPlainRecord,
  readArray,
  readBooleanOr,
  readNumberOr,
  readPath,
  readRecord,
  readStockEntityKind,
  readString,
  readStringOr,
  type StockEntityKind,
  type UnknownRecord,
} from "../../shared/decode"
import { formatScreamingSnakeCase } from "../../shared/fp"
import {
  makeDecodeError,
  postGraphql,
  type GraphqlError,
} from "../../shared/graphql"
import { type DcrUrlConfig, resolveEntityHref } from "../../shared/url"
import { INITIAL_CURSORS, isSearchMode } from "./state"
import {
  SEARCH_FETCH_LIMIT,
  type BrowseCursors,
  type CatalogEntityFilter,
  type CatalogEntry,
  type CatalogGroupFilter,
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

type CatalogFetchError = GraphqlError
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

const formatCatalogFieldLabel = formatScreamingSnakeCase

const shouldShowMatchValue = (rawField: string): boolean =>
  rawField !== "SUMMARY" && rawField !== "PUBLIC_NOTE"

type RecordStage = Readonly<{ record: UnknownRecord }>
type IdStage = RecordStage & Readonly<{ id: string }>
type EntityStage = IdStage & Readonly<{ entity: StockEntityKind }>

const listRecordOf = ({
  listRecord,
}: Readonly<{ listRecord: UnknownRecord }>): UnknownRecord => listRecord

const decodeSearchEntry = (
  urlConfig: DcrUrlConfig,
): ((raw: unknown) => Option<CatalogEntry>) => {
  const decode = (raw: unknown): Option<CatalogEntry> =>
    pipe(
      raw,
      readRecord,
      ObindTo("record"),
      Obind(
        "id",
        flow((stage: RecordStage) => stage.record, readString("id")),
      ),
      Obind(
        "entity",
        flow((stage: IdStage) => stage.record, readStockEntityKind("entity")),
      ),
      Olet(
        "field",
        flow((stage: EntityStage) => stage.record, readStringOr("field", "")),
      ),
      Omap(({ record, id, entity, field }): CatalogEntry => {
        const entry: CatalogEntry = {
          id,
          entity,
          title: pipe(record, readStringOr("stock_label", id)),
          summary: pipe(record, readStringOr("summary", "")),
          inStock: pipe(record, readBooleanOr("in_stock", false)),
          stockType: pipe(record, readStringOr("stock_type", "regular")),
          href: resolveEntityHref(urlConfig, entity, id),
          match: Osome({
            field,
            fieldLabel: formatCatalogFieldLabel(field),
            displayText: pipe(record, readStringOr("display_text", "")),
            showValue: shouldShowMatchValue(field),
            score: pipe(record, readNumberOr("score", 0)),
          }),
        }
        return entry
      }),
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
      ObindTo("record"),
      Obind(
        "id",
        flow((stage: RecordStage) => stage.record, readString("id")),
      ),
      Omap(({ record, id }): CatalogEntry => {
        const entry: CatalogEntry = {
          id,
          entity,
          title: pipe(record, readStringOr(titleKey, id)),
          summary: pipe(record, readStringOr("summary", "")),
          inStock: pipe(record, readBooleanOr("in_stock", false)),
          stockType: "regular",
          href: resolveEntityHref(urlConfig, entity, id),
          match: Onone,
        }
        return entry
      }),
    )
  return decode
}

const decodeSearchStocksPayload = (
  urlConfig: DcrUrlConfig,
): ((
  dataRoot: UnknownRecord,
) => Either<CatalogFetchError, ReadonlyArray<CatalogEntry>>) => {
  const decode = (
    dataRoot: UnknownRecord,
  ): Either<CatalogFetchError, ReadonlyArray<CatalogEntry>> =>
    pipe(
      dataRoot,
      readPath(["searchStocks", "results"]),
      Ofilter(Array.isArray),
      Omap(RAfilterMap(decodeSearchEntry(urlConfig))),
      EfromOption(
        makeDecodeError("GraphQL response is missing searchStocks.results."),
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
) => Either<CatalogFetchError, BrowseStreamResult>) => {
  const decode = (
    dataRoot: UnknownRecord,
  ): Either<CatalogFetchError, BrowseStreamResult> =>
    pipe(
      dataRoot,
      readPath([rootKey]),
      Ofilter(isPlainRecord),
      ObindTo("listRecord"),
      Obind("items", flow(listRecordOf, readArray(itemsKey))),
      Omap(({ listRecord, items }): BrowseStreamResult => {
        const result: BrowseStreamResult = {
          entries: pipe(
            items,
            RAfilterMap(decodeBrowseEntry(entity, titleKey, urlConfig)),
          ),
          nextCursor: pipe(listRecord, readNumberOr("nextCursor", 0)),
          totalCount: pipe(listRecord, readNumberOr("totalCount", 0)),
        }
        return result
      }),
      EfromOption(
        makeDecodeError(`GraphQL response is missing ${rootKey}.${itemsKey}.`),
      ),
    )
  return decode
}

const STRAIN_TYPE_BY_GROUP: Readonly<Record<CatalogGroupFilter, string>> = {
  all: "ALL",
  regular: "REGULAR",
  gwdi: "GWDI",
  bacterial: "BACTERIAL",
  goldenbraid: "ALL",
}

const PLASMID_TYPE_BY_GROUP: Readonly<Record<CatalogGroupFilter, string>> = {
  all: "ALL",
  regular: "REGULAR",
  goldenbraid: "GOLDEN_BRAID",
  gwdi: "ALL",
  bacterial: "ALL",
}

const buildStrainFilter = (
  group: CatalogGroupFilter,
  onlyInStock: boolean,
): UnknownRecord => {
  const strainType = STRAIN_TYPE_BY_GROUP[group]
  return pipe(
    onlyInStock,
    Bmatch<UnknownRecord>(
      () => {
        return { strain_type: strainType }
      },
      () => {
        return { strain_type: strainType, in_stock: true }
      },
    ),
  )
}

const buildPlasmidFilter = (
  group: CatalogGroupFilter,
  onlyInStock: boolean,
): UnknownRecord => {
  const plasmidType = PLASMID_TYPE_BY_GROUP[group]
  return pipe(
    onlyInStock,
    Bmatch<UnknownRecord>(
      () => {
        return { plasmid_type: plasmidType }
      },
      () => {
        return { plasmid_type: plasmidType, in_stock: true }
      },
    ),
  )
}

const SEARCH_VARIABLES_BY_ENTITY: Readonly<
  Record<CatalogEntityFilter, (query: string) => UnknownRecord>
> = {
  all: (query) => {
    return { query, limit: SEARCH_FETCH_LIMIT }
  },
  strain: (query) => {
    return { query, limit: SEARCH_FETCH_LIMIT, entity: "STRAIN" }
  },
  plasmid: (query) => {
    return { query, limit: SEARCH_FETCH_LIMIT, entity: "PLASMID" }
  },
}

const filterInStockEntries = (
  onlyInStock: boolean,
): ((entries: ReadonlyArray<CatalogEntry>) => ReadonlyArray<CatalogEntry>) =>
  pipe(
    onlyInStock,
    Bmatch<
      (entries: ReadonlyArray<CatalogEntry>) => ReadonlyArray<CatalogEntry>
    >(
      () => identity,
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
      Bmatch<
        (entries: ReadonlyArray<CatalogEntry>) => ReadonlyArray<CatalogEntry>
      >(
        () => RAfilter((entry: CatalogEntry) => entry.stockType === group),
        () => identity,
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
    postGraphql({
      graphqlUrl: params.graphqlUrl,
      query: STRAIN_LIST_QUERY,
      variables: {
        cursor,
        limit,
        filter: buildStrainFilter(params.group, params.onlyInStock),
      },
      signal: params.signal,
    }),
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
        entries: pipe(stream.entries, filterInStockEntries(params.onlyInStock)),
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
    postGraphql({
      graphqlUrl: params.graphqlUrl,
      query: PLASMID_LIST_QUERY,
      variables: {
        cursor,
        limit,
        filter: buildPlasmidFilter(params.group, params.onlyInStock),
      },
      signal: params.signal,
    }),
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
        entries: pipe(stream.entries, filterInStockEntries(params.onlyInStock)),
        nextCursor: stream.nextCursor,
        totalCount: stream.totalCount,
      }
      return filtered
    }),
  )

type BrowsePageContext = Readonly<{
  params: FetchCatalogPageParams
  strainCursor: number
  plasmidCursor: number
}>

const fetchAllStreams = ({
  params,
  strainCursor,
  plasmidCursor,
}: BrowsePageContext): TaskEither<CatalogFetchError, CatalogPagePayload> => {
  const halfLimit = Math.max(1, Math.ceil(params.pageSize / 2))
  const strainTask = pipe(
    !params.isLoadMore || strainCursor > 0,
    Bmatch(
      () => TEright<CatalogFetchError, BrowseStreamResult>(EMPTY_STREAM_RESULT),
      () => fetchStrainStream(params, strainCursor, halfLimit),
    ),
  )
  const plasmidTask = pipe(
    !params.isLoadMore || plasmidCursor > 0,
    Bmatch(
      () => TEright<CatalogFetchError, BrowseStreamResult>(EMPTY_STREAM_RESULT),
      () => fetchPlasmidStream(params, plasmidCursor, halfLimit),
    ),
  )
  return pipe(
    TEDo,
    TEapS("strains", strainTask),
    TEapS("plasmids", plasmidTask),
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
  )
}

const fetchStrainOnlyPage = ({
  params,
  strainCursor,
}: BrowsePageContext): TaskEither<CatalogFetchError, CatalogPagePayload> =>
  pipe(
    fetchStrainStream(params, strainCursor, params.pageSize),
    TEmap((stream): CatalogPagePayload => {
      const payload: CatalogPagePayload = {
        entries: stream.entries,
        totalCount: stream.totalCount,
        cursors: { strainNextCursor: stream.nextCursor, plasmidNextCursor: 0 },
      }
      return payload
    }),
  )

const fetchPlasmidOnlyPage = ({
  params,
  plasmidCursor,
}: BrowsePageContext): TaskEither<CatalogFetchError, CatalogPagePayload> =>
  pipe(
    fetchPlasmidStream(params, plasmidCursor, params.pageSize),
    TEmap((stream): CatalogPagePayload => {
      const payload: CatalogPagePayload = {
        entries: stream.entries,
        totalCount: stream.totalCount,
        cursors: { strainNextCursor: 0, plasmidNextCursor: stream.nextCursor },
      }
      return payload
    }),
  )

const BROWSE_PAGE_FETCHERS: Readonly<
  Record<
    CatalogEntityFilter,
    (ctx: BrowsePageContext) => TaskEither<CatalogFetchError, CatalogPagePayload>
  >
> = {
  all: fetchAllStreams,
  strain: fetchStrainOnlyPage,
  plasmid: fetchPlasmidOnlyPage,
}

type BrowseSeed = Readonly<{ params: FetchCatalogPageParams }>
type BrowseWithStrainCursor = BrowseSeed & Readonly<{ strainCursor: number }>

const dispatchBrowsePage = (
  ctx: BrowsePageContext,
): TaskEither<CatalogFetchError, CatalogPagePayload> =>
  BROWSE_PAGE_FETCHERS[ctx.params.entity](ctx)

const fetchBrowsePage: (
  params: FetchCatalogPageParams,
) => TaskEither<CatalogFetchError, CatalogPagePayload> = flow(
  IdbindTo("params"),
  Idlet("strainCursor", ({ params }: BrowseSeed) =>
    pipe(
      params.isLoadMore,
      Bmatch(
        () => 0,
        () => params.cursors.strainNextCursor,
      ),
    ),
  ),
  Idlet("plasmidCursor", ({ params }: BrowseWithStrainCursor) =>
    pipe(
      params.isLoadMore,
      Bmatch(
        () => 0,
        () => params.cursors.plasmidNextCursor,
      ),
    ),
  ),
  Idmap(dispatchBrowsePage),
)

const fetchSearchPage = (
  params: FetchCatalogPageParams,
): TaskEither<CatalogFetchError, CatalogPagePayload> =>
  pipe(
    postGraphql({
      graphqlUrl: params.graphqlUrl,
      query: SEARCH_STOCKS_QUERY,
      variables: SEARCH_VARIABLES_BY_ENTITY[params.entity](params.query),
      signal: params.signal,
    }),
    TEflatMapEither(decodeSearchStocksPayload(params.urlConfig)),
    TEmap((entries): CatalogPagePayload => {
      const filtered = pipe(
        entries,
        filterSearchEntries(params.group, params.onlyInStock),
      )
      const payload: CatalogPagePayload = {
        entries: filtered,
        totalCount: filtered.length,
        cursors: INITIAL_CURSORS,
      }
      return payload
    }),
  )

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
      () => fetchSearchPage(params),
    ),
  )

export {
  PLASMID_LIST_QUERY,
  SEARCH_STOCKS_QUERY,
  STRAIN_LIST_QUERY,
  decodeBrowseListPayload,
  decodeSearchStocksPayload,
  fetchCatalogPage,
  formatCatalogFieldLabel,
}
export type { CatalogFetchError, CatalogPagePayload, FetchCatalogPageParams }
