import { match as Bmatch } from "fp-ts/boolean"
import {
  flatMap as EflatMap,
  fromOption as EfromOption,
  fromPredicate as EfromPredicate,
  left as Eleft,
  type Either,
} from "fp-ts/Either"
import { flow, pipe } from "fp-ts/function"
import {
  filter as Ofilter,
  flatMap as OflatMap,
  fromNullable as OfromNullable,
  getOrElse as OgetOrElse,
  match as Omatch,
  type Option,
} from "fp-ts/Option"
import { findFirstMap as RAfindFirstMap } from "fp-ts/ReadonlyArray"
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
import { type Case, matchRefinement } from "./fp"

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

type GraphqlErrorHandlers<R> = {
  readonly [K in GraphqlError["type"]]: (
    error: Extract<GraphqlError, { type: K }>,
  ) => R
}

/**
 * Compile-time exhaustive, cast-free fold over `GraphqlError`.
 */
const foldGraphqlError = <R>(
  handlers: GraphqlErrorHandlers<R>,
): ((error: GraphqlError) => R) => {
  const casesByType: Readonly<
    Record<GraphqlError["type"], Case<GraphqlError, R>>
  > = {
    NetworkError: matchRefinement(isNetworkError, handlers.NetworkError),
    HttpError: matchRefinement(isHttpError, handlers.HttpError),
    JsonError: matchRefinement(isJsonError, handlers.JsonError),
    GraphqlError: matchRefinement(isGraphqlResponseError, handlers.GraphqlError),
    DecodeError: matchRefinement(isDecodeError, handlers.DecodeError),
  }
  const cases = Object.values(casesByType)
  const fold = (error: GraphqlError): R =>
    pipe(
      cases,
      RAfindFirstMap((arm) => arm(error)),
      OgetOrElse(() =>
        handlers.DecodeError({
          type: "DecodeError",
          message: "Unexpected GraphQL error.",
        }),
      ),
    )
  return fold
}

/**
 * Formats any `GraphqlError` variant into a user-facing message.
 */
const formatGraphqlError = (
  networkFallback: string,
): ((error: GraphqlError) => string) =>
  foldGraphqlError({
    NetworkError: (error) =>
      pipe(
        error.aborted,
        Bmatch(
          () => networkFallback,
          () => "Request aborted.",
        ),
      ),
    HttpError: (error) => `GraphQL HTTP ${error.status}`,
    JsonError: () => "Invalid JSON returned by GraphQL server.",
    GraphqlError: (error) => error.message,
    DecodeError: (error) => error.message,
  })

export {
  decodeGraphqlDataRoot,
  decodeGraphqlErrorMessage,
  foldGraphqlError,
  formatGraphqlError,
  makeDecodeError,
  postGraphql,
}
export type {
  DecodeError,
  GraphqlError,
  GraphqlErrorHandlers,
  GraphqlResponseError,
  HttpError,
  JsonError,
  NetworkError,
  PostGraphqlParams,
}
