import { html, render } from "lit"
import { afterEach, expect, test } from "vitest"

import { decodeBioEntities, renderBioMarkup, truncateText } from "../format-bio"

afterEach(() => {
  document.body.innerHTML = ""
})

test("decodeBioEntities converts numeric and Greek entities cleanly", () => {
  expect(decodeBioEntities("&gamma;-tubulin &#945;-chain &lt;i&gt;actA&lt;/i&gt;")).toBe(
    "γ-tubulin α-chain <i>actA</i>",
  )
})

test("truncateText leaves short strings intact and appends ellipsis past maxLength", () => {
  expect(truncateText(10)("  sadA null ")).toBe("sadA null")
  expect(truncateText(8)("Dictyostelium discoideum")).toBe("Dictyost…")
})

test("renderBioMarkup turns whitelisted biological tags into real DOM elements", () => {
  const host = document.createElement("div")
  document.body.appendChild(host)
  render(
    html`<p>${renderBioMarkup("axeA1, <i>sadA</i><sup>-</sup> [<b>KO</b><sub>1</sub>]")}</p>`,
    host,
  )

  expect(host.querySelector("i")).toHaveTextContent("sadA")
  expect(host.querySelector("sup")).toHaveTextContent("-")
  expect(host.querySelector("b")).toHaveTextContent("KO")
  expect(host.querySelector("sub")).toHaveTextContent("1")
})

test("renderBioMarkup neutralizes non-whitelisted tags like script as plain text", () => {
  const host = document.createElement("div")
  document.body.appendChild(host)
  render(
    html`<p>${renderBioMarkup("<script>alert(1)</script> <i>myoB</i>")}</p>`,
    host,
  )

  expect(host.querySelector("script")).toBeNull()
  expect(host.querySelector("i")).toHaveTextContent("myoB")
  expect(host.textContent).toContain("<script>alert(1)</script>")
})
