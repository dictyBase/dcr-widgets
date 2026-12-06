import { match as Bmatch } from "fp-ts/boolean"
import { flow, pipe } from "fp-ts/function"
import {
  apS as IdapS,
  Do as IdDo,
  map as Idmap,
} from "fp-ts/Identity"
import { replace as Sreplace, trim as Strim } from "fp-ts/string"

import type { StockEntityKind } from "./decode"
import { isNonEmptyString } from "./fp"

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

const hasTemplate: (template: string) => boolean = flow(Strim, isNonEmptyString)

/**
 * Joins a base Stock Center URL and a relative catalog path without duplicate slashes.
 */
const resolveStockCenterHref = (
  stockcenterUrl: string,
  path: string,
): string =>
  pipe(
    IdDo,
    IdapS("cleanBase", pipe(stockcenterUrl, Sreplace(/\/+$/, ""))),
    IdapS("cleanPath", pipe(path, Sreplace(/^\/+/, ""))),
    Idmap(({ cleanBase, cleanPath }) => `${cleanBase}/${cleanPath}`),
  )

/**
 * Replaces `{id}` and `{query}` placeholders in a URL template with encoded values.
 */
const applyUrlTemplate = (
  template: string,
  params: UrlTemplateParams,
): string =>
  pipe(
    template,
    Strim,
    Sreplace(/\{id\}/g, encodeURIComponent(params.id ?? "")),
    Sreplace(/\{query\}/g, encodeURIComponent(params.query ?? "")),
  )

/**
 * Resolves a strain detail URL using Option C (`strainUrlTemplate`) when present,
 * falling back to Option A (`stockcenterUrl` + `/strains/{id}`).
 */
const resolveStrainHref = (config: DcrUrlConfig, id: string): string =>
  pipe(
    config.strainUrlTemplate,
    hasTemplate,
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
    config.plasmidUrlTemplate,
    hasTemplate,
    Bmatch(
      () =>
        resolveStockCenterHref(
          config.stockcenterUrl,
          `plasmids/${encodeURIComponent(id)}`,
        ),
      () => applyUrlTemplate(config.plasmidUrlTemplate, { id }),
    ),
  )

const ENTITY_HREF_RESOLVERS: Readonly<
  Record<StockEntityKind, (config: DcrUrlConfig, id: string) => string>
> = {
  STRAIN: resolveStrainHref,
  PLASMID: resolvePlasmidHref,
}

/**
 * Resolves a strain or plasmid detail URL by entity kind.
 */
const resolveEntityHref = (
  config: DcrUrlConfig,
  entity: StockEntityKind,
  id: string,
): string => ENTITY_HREF_RESOLVERS[entity](config, id)

/**
 * Resolves a full catalog query URL using Option C (`catalogUrlTemplate`) when present,
 * falling back to Option A (`stockcenterUrl` + `/catalog?q={query}`).
 */
const resolveCatalogHref = (config: DcrUrlConfig, query: string): string =>
  pipe(
    config.catalogUrlTemplate,
    hasTemplate,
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
  resolveEntityHref,
  resolvePlasmidHref,
  resolveStockCenterHref,
  resolveStrainHref,
}
export type { DcrUrlConfig, UrlTemplateParams }
