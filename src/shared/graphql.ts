import { match as Bmatch } from "fp-ts/boolean"
import {
  flatMap as EflatMap,
  fromOption as EfromOption,
  fromPredicate as EfromPredicate,
  left as Eleft,
  type Either,
} from "fp-ts/Either"
import { constant, flow, pipe } from "fp-ts/function"
import {
  filter as Ofilter,
  flatMap as OflatMap,
  fromNullable as OfromNullable,
  match as Omatch,
  type Option,
} from "fp-ts/Option"
import {
  flatMap as TEflatMap,
  flatMapEither as TEflatMapEither,
  tryCatch as TEtryCatch,
  type TaskEither,
} from "fp-ts/TaskEither"

import {
  readProperty,
  readRecord,
  readString,
  type UnknownRecord,
} from "./decode"
import { match, matchRefinement } from "./fp"

type NetworkError = Readonly<{
  type: "NetworkError"
  aborted: boolean
  cause: unknown
}>
type HttpError = Readonly<{ type: "HttpError"; status: number }>
type JsonError = Readonly<{ type: "JsonError"; cause: unknown }>
type GraphqlResponseError = Readonly<{ type: "GraphqlError"; message: string }>
type DecodeError = Readonly<{ type: "DecodeError"; message: string }>

type GraphqlError =
  | NetworkError
  | HttpError
  | JsonError
  | GraphqlResponseError
  | DecodeError

type PostGraphqlParams = Readonly<{
  graphqlUrl: string
  query: string
  variables: UnknownRecord
  signal: AbortSignal
}>

const makeDecodeError = (message: string): (() => DecodeError) => {
  const error: DecodeError = { type: "DecodeError", message }
  return () => error
}

const toNetworkError = (cause: unknown): NetworkError => {
  const error: NetworkError = {
    type: "NetworkError",
    aborted: cause instanceof DOMException && cause.name === "AbortError",
    cause,
  }
  return error
}

const toJsonError = (cause: unknown): JsonError => {
  const error: JsonError = { type: "JsonError", cause }
  return error
}

const requireOkResponse = (
  response: Response,
): Either<GraphqlError, Response> =>
  pipe(
    response,
    EfromPredicate(
      (res) => res.ok,
      (res): HttpError => {
        const error: HttpError = { type: "HttpError", status: res.status }
        return error
      },
    ),
  )

const readResponseJson = (
  response: Response,
): TaskEither<GraphqlError, unknown> =>
  TEtryCatch((): Promise<unknown> => response.json(), toJsonError)

const decodeGraphqlErrorMessage = (record: UnknownRecord): Option<string> =>
  pipe(
    record,
    readProperty("errors"),
    Ofilter(Array.isArray),
    OflatMap((errors) => OfromNullable(errors.at(0))),
    OflatMap(readRecord),
    OflatMap(readString("message")),
  )

const readDataObject = (
  record: UnknownRecord,
): Either<GraphqlError, UnknownRecord> =>
  pipe(
    record,
    readProperty("data"),
    OflatMap(readRecord),
    EfromOption(makeDecodeError("GraphQL response is missing a data object.")),
  )

const decodeRootRecord = (
  record: UnknownRecord,
): Either<GraphqlError, UnknownRecord> =>
  pipe(
    record,
    decodeGraphqlErrorMessage,
    Omatch(
      () => readDataObject(record),
      (message): Either<GraphqlError, UnknownRecord> =>
        Eleft({ type: "GraphqlError", message }),
    ),
  )

/**
 * Decodes a raw GraphQL JSON payload into its `data` root object,
 * surfacing top-level GraphQL `errors[0].message` when present.
 */
const decodeGraphqlDataRoot: (
  raw: unknown,
) => Either<GraphqlError, UnknownRecord> = flow(
  readRecord,
  EfromOption(makeDecodeError("Expected a JSON object from GraphQL API.")),
  EflatMap(decodeRootRecord),
)

/**
 * Lazy `TaskEither` GraphQL `POST` transport. Preserves failure `cause`
 * and decodes the top-level `{ data, errors }` envelope.
 */
const postGraphql = ({
  graphqlUrl,
  query,
  variables,
  signal,
}: PostGraphqlParams): TaskEither<GraphqlError, UnknownRecord> =>
  pipe(
    TEtryCatch(
      () =>
        fetch(graphqlUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, variables }),
          signal,
        }),
      toNetworkError,
    ),
    TEflatMapEither(requireOkResponse),
    TEflatMap(readResponseJson),
    TEflatMapEither(decodeGraphqlDataRoot),
  )

const isNetworkError = (error: GraphqlError): error is NetworkError =>
  error.type === "NetworkError"

const isHttpError = (error: GraphqlError): error is HttpError =>
  error.type === "HttpError"

const isJsonError = (error: GraphqlError): error is JsonError =>
  error.type === "JsonError"

const isGraphqlResponseError = (
  error: GraphqlError,
): error is GraphqlResponseError => error.type === "GraphqlError"

const isDecodeError = (error: GraphqlError): error is DecodeError =>
  error.type === "DecodeError"

const formatNetworkError = (
  networkFallback: string,
): ((error: NetworkError) => string) => {
  const format = (error: NetworkError): string =>
    pipe(
      error.aborted,
      Bmatch(constant(networkFallback), constant("Request aborted.")),
    )
  return format
}

/**
 * Formats any `GraphqlError` variant into a user-facing message.
 */
const formatGraphqlError = (
  networkFallback: string,
): ((error: GraphqlError) => string) =>
  match<GraphqlError, string>(networkFallback, [
    matchRefinement(isNetworkError, formatNetworkError(networkFallback)),
    matchRefinement(isHttpError, ({ status }) => `GraphQL HTTP ${status}`),
    matchRefinement(
      isJsonError,
      constant("Invalid JSON returned by GraphQL server."),
    ),
    matchRefinement(isGraphqlResponseError, ({ message }) => message),
    matchRefinement(isDecodeError, ({ message }) => message),
  ])

export {
  decodeGraphqlDataRoot,
  decodeGraphqlErrorMessage,
  formatGraphqlError,
  makeDecodeError,
  postGraphql,
}
export type {
  DecodeError,
  GraphqlError,
  GraphqlResponseError,
  HttpError,
  JsonError,
  NetworkError,
  PostGraphqlParams,
}
