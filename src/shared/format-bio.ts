import { match as Bmatch } from "fp-ts/boolean"
import { flow, pipe } from "fp-ts/function"
import {
  apS as IdapS,
  Do as IdDo,
  let as Idlet,
  map as Idmap,
} from "fp-ts/Identity"
import { fromNullable as OfromNullable, match as Omatch } from "fp-ts/Option"
import {
  replace as Sreplace,
  slice as Sslice,
  toLowerCase as StoLowerCase,
  trim as Strim,
} from "fp-ts/string"
import { html, type TemplateResult } from "lit"

import { match, matchCase, stringEq } from "./fp"

const BIO_TAG_PATTERN = /<(i|b|sup|sub)>([\s\S]*?)<\/\1>/i

/**
 * Decodes numeric HTML entities and common scientific symbol entities into plain text.
 */
const decodeBioEntities = (raw: string): string =>
  pipe(
    raw.replaceAll(/&#(\d+);/g, (_match, decimal: string) =>
      String.fromCodePoint(Number(decimal)),
    ),
    Sreplace(/&gamma;/g, "γ"),
    Sreplace(/&alpha;/g, "α"),
    Sreplace(/&beta;/g, "β"),
    Sreplace(/&Delta;/g, "Δ"),
    Sreplace(/&delta;/g, "δ"),
    Sreplace(/&mu;/g, "μ"),
    Sreplace(/&lt;/g, "<"),
    Sreplace(/&gt;/g, ">"),
    Sreplace(/&amp;/g, "&"),
  )

/**
 * Truncates text at `maxLength` characters with an ellipsis when exceeded.
 */
const truncateText = (maxLength: number): ((text: string) => string) => {
  const applyTruncation = (text: string): string =>
    pipe(
      text,
      Strim,
      (clean) =>
        pipe(
          clean.length > maxLength,
          Bmatch(
            () => clean,
            () => `${Strim(pipe(clean, Sslice(0, maxLength)))}…`,
          ),
        ),
    )
  return applyTruncation
}

const wrapBioTag = (
  tagName: string,
  inner: TemplateResult | string,
): TemplateResult | string =>
  pipe(
    tagName,
    match<string, TemplateResult | string>(inner, [
      matchCase(stringEq("i"), () => html`<i>${inner}</i>`),
      matchCase(stringEq("b"), () => html`<b>${inner}</b>`),
      matchCase(stringEq("sup"), () => html`<sup>${inner}</sup>`),
      matchCase(stringEq("sub"), () => html`<sub>${inner}</sub>`),
    ]),
  )

type BioMatchSeed = Readonly<{ text: string; found: RegExpExecArray }>
type BioMatchWithPrefix = BioMatchSeed & Readonly<{ prefix: string }>
type BioMatchWithSuffix = BioMatchWithPrefix & Readonly<{ suffix: string }>
type BioMatchWithTag = BioMatchWithSuffix & Readonly<{ tag: string }>
type BioMatchReady = BioMatchWithTag &
  Readonly<{ inner: TemplateResult | string }>

const renderMatchedBioNode = ({
  prefix,
  suffix,
  tag,
  inner,
}: BioMatchReady): TemplateResult =>
  html`${prefix}${wrapBioTag(tag, inner)}${renderBioNodes(suffix)}`

const renderBioNodes = (text: string): TemplateResult | string =>
  pipe(
    BIO_TAG_PATTERN.exec(text),
    OfromNullable,
    Omatch<RegExpExecArray, TemplateResult | string>(
      () => text,
      (found) =>
        pipe(
          IdDo,
          IdapS("text", text),
          IdapS("found", found),
          Idlet("prefix", ({ text: src, found: m }: BioMatchSeed) =>
            pipe(src, Sslice(0, m.index)),
          ),
          Idlet("suffix", ({ text: src, found: m }: BioMatchWithPrefix) =>
            pipe(src, Sslice(m.index + m[0].length, src.length)),
          ),
          Idlet("tag", ({ found: m }: BioMatchWithSuffix) =>
            pipe(m[1] ?? "", StoLowerCase),
          ),
          Idlet("inner", ({ found: m }: BioMatchWithTag) =>
            renderBioNodes(m[2] ?? ""),
          ),
          Idmap(renderMatchedBioNode),
        ),
    ),
  )

/**
 * Safely renders biological markup (`<i>`, `<b>`, `<sup>`, `<sub>` and HTML entities)
 * as Lit template nodes without raw HTML injection.
 */
const renderBioMarkup: (raw: string) => TemplateResult | string = flow(
  decodeBioEntities,
  renderBioNodes,
)

export { decodeBioEntities, renderBioMarkup, truncateText }
