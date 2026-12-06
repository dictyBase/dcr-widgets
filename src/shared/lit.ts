import { match as Bmatch } from "fp-ts/boolean"
import { constant, constVoid, pipe, type LazyArg } from "fp-ts/function"
import type { IO } from "fp-ts/IO"
import { match as Omatch, type Option } from "fp-ts/Option"
import { nothing, type TemplateResult } from "lit"

import { whenIO } from "./fp"

type DcrTarget = "_self" | "_blank"
type NavigateHandler = (href: string, target: DcrTarget) => void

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
): TemplateResult | typeof nothing =>
  pipe(
    condition,
    Bmatch<TemplateResult | typeof nothing>(() => nothing, render),
  )

const fromOptionTemplate = <A>(
  option: Option<A>,
  render: (value: A) => TemplateResult,
): TemplateResult | typeof nothing =>
  pipe(
    option,
    Omatch<A, TemplateResult | typeof nothing>(() => nothing, render),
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
  classWhen,
  defaultNavigateHandler,
  dispatchCancelableEvent,
  dispatchComposedEvent,
  fromOptionTemplate,
  handleAnchorNavigationIO,
  registerElement,
  toAriaBool,
  toRelAttr,
  whenTemplate,
}
export type { AnchorClickNavigationParams, DcrTarget, NavigateHandler }
