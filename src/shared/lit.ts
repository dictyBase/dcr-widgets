import { match as Bmatch } from "fp-ts/boolean"
import { constant, constVoid, flow, pipe, type LazyArg } from "fp-ts/function"
import type { IO } from "fp-ts/IO"
import { concatAll as MconcatAll, type Monoid } from "fp-ts/Monoid"
import { match as Omatch, type Option } from "fp-ts/Option"
import type { Predicate } from "fp-ts/Predicate"
import { map as RAmap } from "fp-ts/ReadonlyArray"
import { html, nothing, type TemplateResult } from "lit"

import type { StockEntityKind } from "./decode"
import { whenIO } from "./fp"

type DcrTarget = "_self" | "_blank"
type NavigateHandler = (href: string, target: DcrTarget) => void
type TemplateNode = TemplateResult | typeof nothing
type TemplateView<P> = (props: P) => TemplateNode

const MonoidTemplate: Monoid<TemplateNode> = {
  empty: nothing,
  concat: (first, second) => html`${first}${second}`,
}

const foldViews = <P>(
  views: ReadonlyArray<TemplateView<P>>,
): TemplateView<P> => {
  const renderAll: TemplateView<P> = (props) =>
    pipe(
      views,
      RAmap((view) => view(props)),
      MconcatAll(MonoidTemplate),
    )
  return renderAll
}

const wrapView = <P>(
  frame: (body: TemplateNode) => TemplateResult,
): ((view: TemplateView<P>) => (props: P) => TemplateResult) => {
  const wrap = (view: TemplateView<P>): ((props: P) => TemplateResult) =>
    flow(view, frame)
  return wrap
}

const wrapViewWith = <P>(
  frame: (props: P, body: TemplateNode) => TemplateResult,
): ((view: TemplateView<P>) => (props: P) => TemplateResult) => {
  const wrap = (view: TemplateView<P>): ((props: P) => TemplateResult) => {
    const wrapped = (props: P): TemplateResult => frame(props, view(props))
    return wrapped
  }
  return wrap
}

const guardView = <P>(
  predicate: Predicate<P>,
): ((view: TemplateView<P>) => TemplateView<P>) => {
  const guard = (view: TemplateView<P>): TemplateView<P> => {
    const guarded: TemplateView<P> = (props) =>
      pipe(
        props,
        predicate,
        Bmatch<TemplateNode>(
          () => nothing,
          () => view(props),
        ),
      )
    return guarded
  }
  return guard
}

const ENTITY_BADGE_RENDERERS: Readonly<
  Record<StockEntityKind, LazyArg<TemplateResult>>
> = {
  STRAIN: () => html`
    <span
      part="badge-strain"
      class="inline-flex shrink-0 items-center rounded border border-dcr-strain-border bg-dcr-strain-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-strain-fg uppercase">
      strain
    </span>
  `,
  PLASMID: () => html`
    <span
      part="badge-plasmid"
      class="inline-flex shrink-0 items-center rounded border border-dcr-plasmid-border bg-dcr-plasmid-bg px-1.5 py-0.5 text-[0.65rem] leading-[1.4] font-bold tracking-[0.06em] text-dcr-plasmid-fg uppercase">
      plasmid
    </span>
  `,
}

const renderEntityBadge = (kind: StockEntityKind): TemplateResult =>
  ENTITY_BADGE_RENDERERS[kind]()

const defaultNavigateHandler: NavigateHandler = (href, target) => {
  pipe(
    target === "_blank",
    Bmatch(
      () => {
        window.location.assign(href)
      },
      () => {
        window.open(href, "_blank", "noopener,noreferrer")
      },
    ),
  )
}

const registerElement = (
  tagName: string,
  elementClass: CustomElementConstructor,
): IO<void> => {
  const register: IO<void> = () => {
    pipe(
      customElements.get(tagName) === undefined,
      Bmatch(constVoid, () => {
        customElements.define(tagName, elementClass)
      }),
    )
  }
  return register
}

const whenTemplate = (
  condition: boolean,
  render: LazyArg<TemplateResult>,
): TemplateNode =>
  pipe(
    condition,
    Bmatch<TemplateNode>(() => nothing, render),
  )

const fromOptionTemplate = <A>(
  option: Option<A>,
  render: (value: A) => TemplateResult,
): TemplateNode =>
  pipe(
    option,
    Omatch<A, TemplateNode>(() => nothing, render),
  )

const classWhen = (
  condition: boolean,
  whenTrue: string,
  whenFalse: string,
): string => pipe(condition, Bmatch(constant(whenFalse), constant(whenTrue)))

const toAriaBool = (flag: boolean): "true" | "false" =>
  pipe(
    flag,
    Bmatch(
      () => "false" as const,
      () => "true" as const,
    ),
  )

const toRelAttr = (target: DcrTarget): string | typeof nothing =>
  pipe(
    target === "_blank",
    Bmatch<string | typeof nothing>(
      () => nothing,
      () => "noopener noreferrer",
    ),
  )

const preventDefaultIO = (event: Event): IO<void> => {
  const prevent: IO<void> = () => {
    event.preventDefault()
  }
  return prevent
}

const dispatchCancelableEvent = <D>(
  host: EventTarget,
  type: string,
  detail: D,
): IO<boolean> => {
  const dispatch: IO<boolean> = () =>
    host.dispatchEvent(
      new CustomEvent<D>(type, {
        detail,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    )
  return dispatch
}

const dispatchComposedEvent = <D>(
  host: EventTarget,
  type: string,
  detail: D,
): IO<void> => {
  const dispatch: IO<void> = () => {
    host.dispatchEvent(
      new CustomEvent<D>(type, {
        detail,
        bubbles: true,
        composed: true,
      }),
    )
  }
  return dispatch
}

type AnchorClickNavigationParams = Readonly<{
  allowed: boolean
  event: MouseEvent
  href: string
  target: DcrTarget
  navigateHandler: NavigateHandler
}>

/**
 * Resolves native vs custom navigation after a cancelable anchor-select event.
 * - If the host listener canceled the event (`!allowed`), prevents native navigation.
 * - If a custom `navigateHandler` is installed, prevents native navigation and invokes it.
 * - Otherwise lets the native `<a href target>` link proceed untouched.
 */
const handleAnchorNavigationIO = ({
  allowed,
  event,
  href,
  target,
  navigateHandler,
}: AnchorClickNavigationParams): IO<void> => {
  const preventNative: IO<void> = () => {
    event.preventDefault()
  }
  const runCustom: IO<void> = () => {
    event.preventDefault()
    navigateHandler(href, target)
  }
  const handleAllowed: IO<void> = pipe(
    runCustom,
    whenIO(navigateHandler !== defaultNavigateHandler),
  )
  return pipe(
    allowed,
    Bmatch(
      () => preventNative,
      () => handleAllowed,
    ),
  )
}

export {
  MonoidTemplate,
  classWhen,
  defaultNavigateHandler,
  dispatchCancelableEvent,
  dispatchComposedEvent,
  foldViews,
  fromOptionTemplate,
  guardView,
  handleAnchorNavigationIO,
  preventDefaultIO,
  registerElement,
  renderEntityBadge,
  toAriaBool,
  toRelAttr,
  whenTemplate,
  wrapView,
  wrapViewWith,
}
export type {
  AnchorClickNavigationParams,
  DcrTarget,
  NavigateHandler,
  TemplateNode,
  TemplateView,
}
