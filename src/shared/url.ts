import { pipe } from "fp-ts/function"
import { match as Bmatch } from "fp-ts/boolean"
import { replace as Sreplace, size as Ssize, trim as Strim } from "fp-ts/string"

type DcrUrlConfig = Readonly<{
  stockcenterUrl: string
  strainUrlTemplate: string
  plasmidUrlTemplate: string
  catalogUrlTemplate: string
}>

type UrlTemplateParams = Readonly<{
  id?: string
  query?: string
}>

/**
 * Joins a base Stock Center URL and a relative catalog path without duplicate slashes.
 */
const resolveStockCenterHref = (stockcenterUrl: string, path: string): string => {
  const cleanBase = pipe(stockcenterUrl, Sreplace(/\/+$/, ""))
  const cleanPath = pipe(path, Sreplace(/^\/+/, ""))
  return `${cleanBase}/${cleanPath}`
}

/**
 * Replaces `{id}` and `{query}` placeholders in a URL template with encoded values.
 */
const applyUrlTemplate = (
  template: string,
  params: UrlTemplateParams,
): string => {
  const encodedId = encodeURIComponent(params.id ?? "")
  const encodedQuery = encodeURIComponent(params.query ?? "")
  return pipe(
    template,
    Strim,
    Sreplace(/\{id\}/g, encodedId),
    Sreplace(/\{query\}/g, encodedQuery),
  )
}

const hasTemplate = (template: string): boolean =>
  pipe(template, Strim, Ssize) > 0

/**
 * Resolves a strain detail URL using Option C (`strainUrlTemplate`) when present,
 * falling back to Option A (`stockcenterUrl` + `/strains/{id}`).
 */
const resolveStrainHref = (config: DcrUrlConfig, id: string): string =>
  pipe(
    hasTemplate(config.strainUrlTemplate),
    Bmatch(
      () =>
        resolveStockCenterHref(
          config.stockcenterUrl,
          `strains/${encodeURIComponent(id)}`,
        ),
      () => applyUrlTemplate(config.strainUrlTemplate, { id }),
    ),
  )

/**
 * Resolves a plasmid detail URL using Option C (`plasmidUrlTemplate`) when present,
 * falling back to Option A (`stockcenterUrl` + `/plasmids/{id}`).
 */
const resolvePlasmidHref = (config: DcrUrlConfig, id: string): string =>
  pipe(
    hasTemplate(config.plasmidUrlTemplate),
    Bmatch(
      () =>
        resolveStockCenterHref(
          config.stockcenterUrl,
          `plasmids/${encodeURIComponent(id)}`,
        ),
      () => applyUrlTemplate(config.plasmidUrlTemplate, { id }),
    ),
  )

/**
 * Resolves a full catalog query URL using Option C (`catalogUrlTemplate`) when present,
 * falling back to Option A (`stockcenterUrl` + `/catalog?q={query}`).
 */
const resolveCatalogHref = (config: DcrUrlConfig, query: string): string =>
  pipe(
    hasTemplate(config.catalogUrlTemplate),
    Bmatch(
      () =>
        resolveStockCenterHref(
          config.stockcenterUrl,
          `catalog?q=${encodeURIComponent(query)}`,
        ),
      () => applyUrlTemplate(config.catalogUrlTemplate, { query }),
    ),
  )

export {
  applyUrlTemplate,
  resolveCatalogHref,
  resolvePlasmidHref,
  resolveStockCenterHref,
  resolveStrainHref,
}
export type { DcrUrlConfig, UrlTemplateParams }
