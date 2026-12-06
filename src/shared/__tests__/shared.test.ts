import { left as Eleft, match as Ematch, right as Eright } from "fp-ts/Either"
import { pipe } from "fp-ts/function"
import { isNone, isSome } from "fp-ts/Option"
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  readArray,
  readBooleanOr,
  readNumberOr,
  readPath,
  readStockEntityKind,
  readString,
  readStringOr,
} from "../decode"
import {
  foldEndomorphisms,
  formatScreamingSnakeCase,
  fromOptionEndomorphism,
  joinMiddleDot,
  runTask,
  whenFlagEndomorphism,
} from "../fp"
import {
  decodeGraphqlDataRoot,
  formatGraphqlError,
  postGraphql,
} from "../graphql"
import { resolveEntityHref } from "../url"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("shared/fp", () => {
  test("formatScreamingSnakeCase formats GraphQL enums for display", () => {
    expect(formatScreamingSnakeCase("PLASMID_NAME")).toBe("Plasmid name")
    expect(formatScreamingSnakeCase("GENOTYPE")).toBe("Genotype")
    expect(formatScreamingSnakeCase("")).toBe("")
  })

  test("joinMiddleDot omits empty segments", () => {
    expect(joinMiddleDot(["DBS0236922", "", "Genotype"])).toBe(
      "DBS0236922 · Genotype",
    )
  })

  test("foldEndomorphisms composes conditional and optional updates in order", () => {
    const addDelta = (delta: number): ((n: number) => number) => {
      const apply = (n: number): number => n + delta
      return apply
    }
    const update = foldEndomorphisms<number>([
      (n) => n + 1,
      whenFlagEndomorphism<number>(false)((n) => n * 100),
      whenFlagEndomorphism<number>(true)((n) => n * 2),
      fromOptionEndomorphism<number, number>(
        { _tag: "Some", value: 5 },
        addDelta,
      ),
    ])
    expect(update(3)).toBe(13)
  })
})

describe("shared/decode", () => {
  test("readPath traverses nested records and rejects non-objects", () => {
    const payload = { a: { b: { c: "ok" } } }
    const found = readPath(["a", "b", "c"])(payload)
    expect(isSome(found) && found.value).toBe("ok")
    expect(isNone(readPath(["a", "missing", "c"])(payload))).toBe(true)
    expect(isNone(readPath(["a", "b", "c"])({ a: null }))).toBe(true)
  })

  test("typed field readers validate types and apply fallbacks", () => {
    const rec = {
      id: "DBS1",
      entity: "STRAIN",
      badEntity: "GENE",
      score: 42,
      badScore: Number.NaN,
      inStock: true,
      items: [1, 2],
    }
    expect(readString("id")(rec)).toEqual({ _tag: "Some", value: "DBS1" })
    expect(readStockEntityKind("entity")(rec)).toEqual({
      _tag: "Some",
      value: "STRAIN",
    })
    expect(isNone(readStockEntityKind("badEntity")(rec))).toBe(true)
    expect(readStringOr("missing", "fallback")(rec)).toBe("fallback")
    expect(readNumberOr("score", 0)(rec)).toBe(42)
    expect(readNumberOr("badScore", 0)(rec)).toBe(0)
    expect(readBooleanOr("inStock", false)(rec)).toBe(true)
    expect(readArray("items")(rec)).toEqual({ _tag: "Some", value: [1, 2] })
  })
})

describe("shared/graphql", () => {
  test("decodeGraphqlDataRoot extracts data or surfaces GraphQL/decode errors", () => {
    expect(decodeGraphqlDataRoot({ data: { ok: true } })).toEqual(
      Eright({ ok: true }),
    )
    expect(
      decodeGraphqlDataRoot({ errors: [{ message: "Bad query" }] }),
    ).toEqual(Eleft({ type: "GraphqlError", message: "Bad query" }))
    expect(decodeGraphqlDataRoot("not-an-object")).toEqual(
      Eleft({
        type: "DecodeError",
        message: "Expected a JSON object from GraphQL API.",
      }),
    )
    expect(decodeGraphqlDataRoot({})).toEqual(
      Eleft({
        type: "DecodeError",
        message: "GraphQL response is missing a data object.",
      }),
    )
  })

  test("postGraphql stays lazy until runTask and preserves error causes", () => {
    const cause = new TypeError("offline")
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(cause)
    const controller = new AbortController()

    const task = postGraphql({
      graphqlUrl: "https://example.test/graphql",
      query: "{ ping }",
      variables: {},
      signal: controller.signal,
    })

    expect(fetchSpy).not.toHaveBeenCalled()

    return runTask(task).then((result) => {
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(result).toEqual(
        Eleft({ type: "NetworkError", aborted: false, cause }),
      )
      pipe(
        result,
        Ematch(
          (error) => {
            expect(formatGraphqlError("Fallback message")(error)).toBe(
              "Fallback message",
            )
          },
          () => {
            expect.unreachable("expected NetworkError Left")
          },
        ),
      )
    })
  })

  test("postGraphql reports HTTP errors and JSON parse errors with causes", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Server Error", { status: 503 }),
    )
    return runTask(
      postGraphql({
        graphqlUrl: "https://example.test/graphql",
        query: "{ ping }",
        variables: {},
        signal: new AbortController().signal,
      }),
    )
      .then((httpResult) => {
        expect(httpResult).toEqual(Eleft({ type: "HttpError", status: 503 }))
        pipe(
          httpResult,
          Ematch(
            (error) => {
              expect(formatGraphqlError("Fallback")(error)).toBe(
                "GraphQL HTTP 503",
              )
            },
            () => {
              expect.unreachable("expected HttpError Left")
            },
          ),
        )
      })
      .then(() => {
        const parseCause = new SyntaxError("Unexpected token <")
        const badResponse = new Response("<html>oops</html>", { status: 200 })
        vi.spyOn(badResponse, "json").mockRejectedValueOnce(parseCause)
        vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(badResponse)

        return runTask(
          postGraphql({
            graphqlUrl: "https://example.test/graphql",
            query: "{ ping }",
            variables: {},
            signal: new AbortController().signal,
          }),
        ).then((jsonResult) => {
          expect(jsonResult).toEqual(
            Eleft({ type: "JsonError", cause: parseCause }),
          )
          pipe(
            jsonResult,
            Ematch(
              (error) => {
                expect(formatGraphqlError("Fallback")(error)).toBe(
                  "Invalid JSON returned by GraphQL server.",
                )
              },
              () => {
                expect.unreachable("expected JsonError Left")
              },
            ),
          )
        })
      })
  })
})

describe("shared/url", () => {
  test("resolveEntityHref dispatches strain vs plasmid resolvers", () => {
    const config = {
      stockcenterUrl: "https://dictybase.org/stockcenter/",
      strainUrlTemplate: "",
      plasmidUrlTemplate: "https://lab.edu/p/{id}",
      catalogUrlTemplate: "",
    }
    expect(resolveEntityHref(config, "STRAIN", "DBS1")).toBe(
      "https://dictybase.org/stockcenter/strains/DBS1",
    )
    expect(resolveEntityHref(config, "PLASMID", "DBP1")).toBe(
      "https://lab.edu/p/DBP1",
    )
  })
})
