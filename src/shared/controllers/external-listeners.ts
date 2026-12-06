import { match as Bmatch } from "fp-ts/boolean"
import { identity, pipe } from "fp-ts/function"
import type { IO } from "fp-ts/IO"
import {
  isNone as OisNone,
  none as Onone,
  some as Osome,
  type Option,
} from "fp-ts/Option"
import type { ReactiveController, ReactiveControllerHost } from "lit"

import { type Cleanup, type Effect, optionToIO, runIO, whenIO } from "../fp"

/**
 * Lit ReactiveController managing one replaceable external listener
 * subscription (`Effect` returning a `Cleanup` thunk). Automatically detaches
 * on host disconnect.
 */
class ExternalListenerController implements ReactiveController {
  #cleanup: Option<Cleanup>

  constructor(host: ReactiveControllerHost) {
    this.#cleanup = Onone
    host.addController(this)
  }

  hostDisconnected(): void {
    this.detach()
  }

  detach(): void {
    pipe(this.#cleanup, optionToIO(identity), runIO)
    this.#cleanup = Onone
  }

  attach(register: Effect): void {
    this.detach()
    this.#cleanup = Osome(runIO(register))
  }

  sync(enabled: boolean, register: Effect): void {
    const attachIfNeeded: IO<void> = pipe(
      () => {
        this.#cleanup = Osome(runIO(register))
      },
      whenIO(OisNone(this.#cleanup)),
    )
    const detachEffect: IO<void> = () => {
      this.detach()
    }
    pipe(
      enabled,
      Bmatch(
        () => detachEffect,
        () => attachIfNeeded,
      ),
      runIO,
    )
  }
}

export { ExternalListenerController }
