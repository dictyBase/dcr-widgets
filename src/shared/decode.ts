import { constant, flow, pipe } from "fp-ts/function"
import {
  filter as Ofilter,
  flatMap as OflatMap,
  fromNullable as OfromNullable,
  fromPredicate as OfromPredicate,
  getOrElse as OgetOrElse,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import { reduce as RAreduce } from "fp-ts/ReadonlyArray"

type UnknownRecord = Readonly<Record<string, unknown>>
type StockEntityKind = "STRAIN" | "PLASMID"

const isPlainRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === "string"

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)

const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean"

const isStockEntityKind = (value: string): value is StockEntityKind =>
  value === "STRAIN" || value === "PLASMID"

const readRecord: (value: unknown) => Option<UnknownRecord> =
  OfromPredicate(isPlainRecord)

const readProperty = (
  key: string,
): ((record: UnknownRecord) => Option<unknown>) => {
  const extract = (record: UnknownRecord): Option<unknown> =>
    OfromNullable(record[key])
  return extract
}

const readPath = (
  keys: ReadonlyArray<string>,
): ((record: UnknownRecord) => Option<unknown>) => {
  const extract = (record: UnknownRecord): Option<unknown> =>
    pipe(
      keys,
      RAreduce<string, Option<unknown>>(Osome(record), (acc, key) =>
        pipe(acc, OflatMap(readRecord), OflatMap(readProperty(key))),
      ),
    )
  return extract
}

const readString = (key: string): ((record: UnknownRecord) => Option<string>) =>
  flow(readProperty(key), Ofilter(isString))

const readNumber = (key: string): ((record: UnknownRecord) => Option<number>) =>
  flow(readProperty(key), Ofilter(isFiniteNumber))

const readBoolean = (
  key: string,
): ((record: UnknownRecord) => Option<boolean>) =>
  flow(readProperty(key), Ofilter(isBoolean))

const readArray = (
  key: string,
): ((record: UnknownRecord) => Option<ReadonlyArray<unknown>>) =>
  flow(readProperty(key), Ofilter(Array.isArray))

const readStockEntityKind = (
  key: string,
): ((record: UnknownRecord) => Option<StockEntityKind>) =>
  flow(readString(key), Ofilter(isStockEntityKind))

const readStringOr = (
  key: string,
  fallback: string,
): ((record: UnknownRecord) => string) =>
  flow(readString(key), OgetOrElse(constant(fallback)))

const readNumberOr = (
  key: string,
  fallback: number,
): ((record: UnknownRecord) => number) =>
  flow(readNumber(key), OgetOrElse(constant(fallback)))

const readBooleanOr = (
  key: string,
  fallback: boolean,
): ((record: UnknownRecord) => boolean) =>
  flow(readBoolean(key), OgetOrElse(constant(fallback)))

export {
  isPlainRecord,
  isStockEntityKind,
  readArray,
  readBoolean,
  readBooleanOr,
  readNumber,
  readNumberOr,
  readPath,
  readProperty,
  readRecord,
  readStockEntityKind,
  readString,
  readStringOr,
}
export type { StockEntityKind, UnknownRecord }
