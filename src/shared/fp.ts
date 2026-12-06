import { match as Bmatch } from "fp-ts/boolean"
import {
  getMonoid as getEndomorphismMonoid,
  type Endomorphism,
} from "fp-ts/Endomorphism"
import {
  constant,
  constVoid,
  flow,
  identity,
  pipe,
  type LazyArg,
} from "fp-ts/function"
import { of as IOof, type IO } from "fp-ts/IO"
import { concatAll as MconcatAll, type Monoid } from "fp-ts/Monoid"
import { Eq as NEq, Ord as NOrd } from "fp-ts/number"
import {
  fromPredicate as OfromPredicate,
  getOrElse as OgetOrElse,
  map as Omap,
  match as Omatch,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import { geq, lt } from "fp-ts/Ord"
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
import type { Refinement } from "fp-ts/Refinement"
import {
  Eq as SEq,
  isEmpty as SisEmpty,
  Monoid as SMonoid,
  replace as Sreplace,
  size as Ssize,
  slice as Sslice,
  toLowerCase as StoLowerCase,
  toUpperCase as StoUpperCase,
} from "fp-ts/string"
import type { Task } from "fp-ts/Task"

type LoomError<T extends string> = Readonly<{ type: T; message: string }>
type Cleanup = IO<void>
type Effect = IO<Cleanup>

const constError = <A, T extends string>(
  type: T,
  message: string,
): ((value: A) => LoomError<T>) => constant(Object.freeze({ type, message }))

const runIO = <A>(io: IO<A>): A => io()

const runTask = <A>(task: Task<A>): Promise<A> => task()

const noopIO: IO<void> = IOof(undefined)

const whenIO = (condition: boolean): ((effect: IO<void>) => IO<void>) => {
  const guard = (effect: IO<void>): IO<void> =>
    pipe(
      condition,
      Bmatch(() => noopIO, constant(effect)),
    )
  return guard
}

const whenLazyIO = (
  shouldRun: LazyArg<boolean>,
): ((effect: IO<void>) => IO<void>) => {
  const guard = (effect: IO<void>): IO<void> => {
    const guarded: IO<void> = () =>
      pipe(shouldRun(), Bmatch(constVoid, effect))
    return guarded
  }
  return guard
}

const optionToIO = <A>(
  effect: (value: A) => IO<void>,
): ((option: Option<A>) => IO<void>) => {
  const run = (option: Option<A>): IO<void> =>
    pipe(
      option,
      Omatch(() => noopIO, effect),
    )
  return run
}

const foldEndomorphisms = <S>(
  updaters: ReadonlyArray<Endomorphism<S>>,
): Endomorphism<S> => MconcatAll(getEndomorphismMonoid<S>())(updaters)

const whenEndomorphism = <S>(
  predicate: Predicate<S>,
): ((update: Endomorphism<S>) => Endomorphism<S>) => {
  const guard = (update: Endomorphism<S>): Endomorphism<S> => {
    const apply: Endomorphism<S> = (state) =>
      pipe(
        state,
        predicate,
        Bmatch(
          () => state,
          () => update(state),
        ),
      )
    return apply
  }
  return guard
}

const whenFlagEndomorphism = <S>(
  condition: boolean,
): ((update: Endomorphism<S>) => Endomorphism<S>) => {
  const guard = (update: Endomorphism<S>): Endomorphism<S> =>
    pipe(
      condition,
      Bmatch<Endomorphism<S>>(
        () => identity,
        () => update,
      ),
    )
  return guard
}

const fromOptionEndomorphism = <S, A>(
  option: Option<A>,
  toUpdate: (value: A) => Endomorphism<S>,
): Endomorphism<S> =>
  pipe(
    option,
    Omatch<A, Endomorphism<S>>(() => identity, toUpdate),
  )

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

const isNonEmptyString: Predicate<string> = Pnot(SisEmpty)

type Case<A, B> = (value: A) => Option<B>
type Matcher<A, B> = (value: A) => B

const matchCase = <A, B>(
  predicate: Predicate<A>,
  f: (value: A) => B,
): Case<A, B> => flow(OfromPredicate(predicate), Omap(f))

const matchRefinement = <A, B extends A, R>(
  refinement: Refinement<A, B>,
  f: (value: B) => R,
): Case<A, R> => flow(OfromPredicate(refinement), Omap(f))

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

const capitalizeFirst = (text: string): string =>
  `${pipe(text, Sslice(0, 1), StoUpperCase)}${pipe(text, Sslice(1, text.length))}`

/**
 * Formats an uppercase GraphQL enum value (e.g. `PLASMID_NAME`) for display (`Plasmid name`).
 */
const formatScreamingSnakeCase: (raw: string) => string = flow(
  StoLowerCase,
  Sreplace(/_/g, " "),
  capitalizeFirst,
)

export {
  atLeast,
  below,
  constError,
  foldEndomorphisms,
  formatScreamingSnakeCase,
  fromOptionEndomorphism,
  isNonEmptyString,
  joinMiddleDot,
  match,
  matchCase,
  matchConst,
  matchDefault,
  matchRefinement,
  minStringLength,
  noopIO,
  numberEq,
  optionToIO,
  runIO,
  runTask,
  separatorMonoid,
  stringEq,
  whenEndomorphism,
  whenFlagEndomorphism,
  whenIO,
  whenLazyIO,
}
export type { Case, Cleanup, Effect, LoomError, Matcher }
