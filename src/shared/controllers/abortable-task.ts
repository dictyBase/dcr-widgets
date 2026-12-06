import { flow, pipe } from "fp-ts/function"
import type { IO } from "fp-ts/IO"
import { none as Onone, some as Osome, type Option } from "fp-ts/Option"
import { map as Tmap } from "fp-ts/Task"
import { match as TEmatch, type TaskEither } from "fp-ts/TaskEither"
import type { ReactiveController, ReactiveControllerHost } from "lit"

import { optionToIO, runIO, runTask, whenIO, whenLazyIO } from "../fp"

type TimerHandle = ReturnType<typeof setTimeout>

const clearTimerIO = (timer: TimerHandle): IO<void> => {
  const clear: IO<void> = () => {
    clearTimeout(timer)
  }
  return clear
}

const abortControllerIO = (controller: AbortController): IO<void> => {
  const abort: IO<void> = () => {
    controller.abort()
  }
  return abort
}

type RunTaskParams<E, A> = Readonly<{
  buildTask: (signal: AbortSignal) => TaskEither<E, A>
  onError: (error: E) => IO<void>
  onSuccess: (value: A) => IO<void>
}>

/**
 * Lit ReactiveController owning a debounce timer and an `AbortController`
 * for in-flight `TaskEither` requests. Auto-cancels pending work on disconnect.
 */
class AbortableTaskController implements ReactiveController {
  #debounceTimer: Option<TimerHandle>
  #abortController: Option<AbortController>

  constructor(host: ReactiveControllerHost) {
    this.#debounceTimer = Onone
    this.#abortController = Onone
    host.addController(this)
  }

  hostDisconnected(): void {
    this.cancel()
  }

  clearTimer(): void {
    pipe(this.#debounceTimer, optionToIO(clearTimerIO), runIO)
    this.#debounceTimer = Onone
  }

  abortInflight(): void {
    pipe(this.#abortController, optionToIO(abortControllerIO), runIO)
    this.#abortController = Onone
  }

  cancel(): void {
    this.clearTimer()
    this.abortInflight()
  }

  schedule(delayMs: number, onFire: IO<void>, cancelInflight: boolean): void {
    this.clearTimer()
    pipe(
      () => {
        this.abortInflight()
      },
      whenIO(cancelInflight),
      runIO,
    )
    this.#debounceTimer = Osome(
      setTimeout(() => {
        this.#debounceTimer = Onone
        runIO(onFire)
      }, delayMs),
    )
  }

  run<E, A>({ buildTask, onError, onSuccess }: RunTaskParams<E, A>): void {
    this.abortInflight()
    const controller = new AbortController()
    this.#abortController = Osome(controller)

    const finishWith = (applyOutcome: IO<void>): IO<void> => {
      const complete: IO<void> = () => {
        this.#abortController = Onone
        runIO(applyOutcome)
      }
      return pipe(
        complete,
        whenLazyIO(() => !controller.signal.aborted),
      )
    }

    void pipe(
      controller.signal,
      buildTask,
      TEmatch(onError, onSuccess),
      Tmap(flow(finishWith, runIO)),
      runTask,
    )
  }
}

export { AbortableTaskController }
export type { RunTaskParams }
