import { flow, pipe } from "fp-ts/function"
import { fromNullable as OfromNullable, match as Omatch } from "fp-ts/Option"
import { match as Bmatch } from "fp-ts/boolean"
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
  const applyTruncation = (text: string): string => {
    const clean = Strim(text)
    return pipe(
      clean.length > maxLength,
      Bmatch(
        () => clean,
        () => `${Strim(pipe(clean, Sslice(0, maxLength)))}…`,
      ),
    )
  }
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

const renderBioNodes = (text: string): TemplateResult | string =>
  pipe(
    BIO_TAG_PATTERN.exec(text),
    OfromNullable,
    Omatch<RegExpExecArray, TemplateResult | string>(
      () => text,
      (found) => {
        const matchedLength = found[0].length
        const prefix = pipe(text, Sslice(0, found.index))
        const suffix = pipe(
          text,
          Sslice(found.index + matchedLength, text.length),
        )
        const tag = pipe(found[1] ?? "", StoLowerCase)
        const inner = renderBioNodes(found[2] ?? "")
        return html`${prefix}${wrapBioTag(tag, inner)}${renderBioNodes(suffix)}`
      },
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
