import { constant, flow, pipe } from "fp-ts/function"
import { concatAll as MconcatAll, type Monoid } from "fp-ts/Monoid"
import { geq, lt } from "fp-ts/Ord"
import {
  fromPredicate as OfromPredicate,
  getOrElse as OgetOrElse,
  map as Omap,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import {
  contramap as Pcontramap,
  not as Pnot,
  type Predicate,
} from "fp-ts/Predicate"
import {
  filter as RAfilter,
  findFirstMap as RAfindFirstMap,
  intercalate as RAintercalate,
} from "fp-ts/ReadonlyArray"
import type { Task } from "fp-ts/Task"
import { Eq as NEq, Ord as NOrd } from "fp-ts/number"
import {
  Eq as SEq,
  isEmpty as SisEmpty,
  Monoid as SMonoid,
  size as Ssize,
} from "fp-ts/string"

type LoomError<T extends string> = Readonly<{ type: T; message: string }>

const constError = <A, T extends string>(
  type: T,
  message: string,
): ((value: A) => LoomError<T>) => constant(Object.freeze({ type, message }))

const runTask = <A>(task: Task<A>): Promise<A> => task()

const atLeast = (low: number): Predicate<number> => {
  const isAtLeast: Predicate<number> = (value) => geq(NOrd)(value, low)
  return isAtLeast
}

const below = (high: number): Predicate<number> => {
  const isBelow: Predicate<number> = (value) => lt(NOrd)(value, high)
  return isBelow
}

const numberEq = (expected: number): Predicate<number> => {
  const equalsNumber: Predicate<number> = (value) => NEq.equals(value, expected)
  return equalsNumber
}

const minStringLength = (length: number): Predicate<string> =>
  pipe(atLeast(length), Pcontramap(Ssize))

const stringEq = (expected: string): Predicate<string> => {
  const equalsString: Predicate<string> = (value) => SEq.equals(value, expected)
  return equalsString
}

type Case<A, B> = (value: A) => Option<B>
type Matcher<A, B> = (value: A) => B

const matchCase = <A, B>(
  predicate: Predicate<A>,
  f: (value: A) => B,
): Case<A, B> => flow(OfromPredicate(predicate), Omap(f))

const matchConst = <A, B>(predicate: Predicate<A>, result: B): Case<A, B> =>
  matchCase(predicate, constant(result))

const matchDefault = <A, B>(f: (value: A) => B): Case<A, B> => flow(f, Osome)

const match = <A, B>(
  fallback: B,
  cases: ReadonlyArray<Case<A, B>>,
): Matcher<A, B> => {
  const runMatch: Matcher<A, B> = (value) =>
    pipe(
      cases,
      RAfindFirstMap((arm) => arm(value)),
      OgetOrElse(constant(fallback)),
    )
  return runMatch
}

const isNonEmptyString = Pnot(SisEmpty)

const separatorMonoid = (separator: string): Monoid<string> => {
  const monoid: Monoid<string> = {
    concat: (first, second) =>
      pipe(
        [first, second],
        RAfilter(isNonEmptyString),
        RAintercalate(SMonoid)(separator),
      ),
    empty: "",
  }
  return monoid
}

const joinMiddleDot = MconcatAll(separatorMonoid(" · "))

export {
  atLeast,
  below,
  constError,
  joinMiddleDot,
  match,
  matchCase,
  matchConst,
  matchDefault,
  minStringLength,
  numberEq,
  runTask,
  separatorMonoid,
  stringEq,
}
export type { Case, LoomError, Matcher }
