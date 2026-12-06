import { left as Eleft, right as Eright } from "fp-ts/Either"
import type { IO } from "fp-ts/IO"
import type { TaskEither } from "fp-ts/TaskEither"
import type { ReactiveController, ReactiveControllerHost } from "lit"
import { afterEach, describe, expect, test, vi } from "vitest"

import { AbortableTaskController } from "../controllers/abortable-task"
import { ExternalListenerController } from "../controllers/external-listeners"

const createMockHost = () => {
  const controllers: Array<ReactiveController> = []
  const host: ReactiveControllerHost & {
    disconnect: () => void
  } = {
    addController: (controller) => {
      controllers.push(controller)
    },
    removeController: () => {},
    requestUpdate: () => {},
    updateComplete: Promise.resolve(true),
    disconnect: () => {
      controllers.forEach((controller) => {
        controller.hostDisconnected?.()
      })
    },
  }
  return host
}

const noopIO: IO<void> = () => {}

const flushMicrotasks = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("AbortableTaskController", () => {
  test("aborts in-flight task on hostDisconnected and suppresses late success and error callbacks", () => {
    const host = createMockHost()
    const controller = new AbortableTaskController(host)
    const onSuccess = vi.fn()
    const onError = vi.fn()
    const capturedSignals: Array<AbortSignal> = []
    const resolvers: Array<(value: ReturnType<typeof Eright<string, string>>) => void> = []

    const buildSuccessTask = (signal: AbortSignal): TaskEither<string, string> => {
      capturedSignals.push(signal)
      const task: TaskEither<string, string> = () =>
        new Promise((resolve) => {
          resolvers.push(resolve)
        })
      return task
    }

    controller.run({
      buildTask: buildSuccessTask,
      onError: (err): IO<void> => {
        const handle: IO<void> = () => {
          onError(err)
        }
        return handle
      },
      onSuccess: (val): IO<void> => {
        const handle: IO<void> = () => {
          onSuccess(val)
        }
        return handle
      },
    })

    expect(capturedSignals.at(0)?.aborted).toBe(false)
    host.disconnect()
    expect(capturedSignals.at(0)?.aborted).toBe(true)

    resolvers.at(0)?.(Eright("stale-ok"))
    return flushMicrotasks().then(() => {
      expect(onSuccess).not.toHaveBeenCalled()
      expect(onError).not.toHaveBeenCalled()

      // Re-running after reconnect executes once and delivers result
      const errorResolvers: Array<(value: ReturnType<typeof Eleft<string, string>>) => void> = []
      const buildErrorTask = (signal: AbortSignal): TaskEither<string, string> => {
        capturedSignals.push(signal)
        const task: TaskEither<string, string> = () =>
          new Promise((resolve) => {
            errorResolvers.push(resolve)
          })
        return task
      }

      controller.run({
        buildTask: buildErrorTask,
        onError: (err): IO<void> => {
          const handle: IO<void> = () => {
            onError(err)
          }
          return handle
        },
        onSuccess: (val): IO<void> => {
          const handle: IO<void> = () => {
            onSuccess(val)
          }
          return handle
        },
      })

      host.disconnect()
      expect(capturedSignals.at(1)?.aborted).toBe(true)
      errorResolvers.at(0)?.(Eleft("stale-err"))
      return flushMicrotasks().then(() => {
        expect(onError).not.toHaveBeenCalled()

        const freshCalls = vi.fn()
        controller.run({
          buildTask: () => {
            const task: TaskEither<string, string> = () => {
              freshCalls()
              return Promise.resolve(Eright("fresh"))
            }
            return task
          },
          onError: () => noopIO,
          onSuccess: (val): IO<void> => {
            const handle: IO<void> = () => {
              onSuccess(val)
            }
            return handle
          },
        })

        return flushMicrotasks().then(() => {
          expect(freshCalls).toHaveBeenCalledTimes(1)
          expect(onSuccess).toHaveBeenCalledWith("fresh")
        })
      })
    })
  })

  test("honors cancelInflight flag on schedule (true aborts active request, false preserves it)", () => {
    vi.useFakeTimers()
    const host = createMockHost()
    const controller = new AbortableTaskController(host)
    const signals: Array<AbortSignal> = []
    const onFire = vi.fn()

    controller.run({
      buildTask: (signal): TaskEither<string, string> => {
        signals.push(signal)
        const task: TaskEither<string, string> = () => new Promise(() => {})
        return task
      },
      onError: () => noopIO,
      onSuccess: () => noopIO,
    })

    controller.schedule(200, onFire, false)
    expect(signals.at(0)?.aborted).toBe(false)

    controller.schedule(200, onFire, true)
    expect(signals.at(0)?.aborted).toBe(true)

    vi.advanceTimersByTime(200)
    expect(onFire).toHaveBeenCalledTimes(1)
  })
})

describe("ExternalListenerController", () => {
  test("replaces listener on attach, syncs idempotently, and detaches on hostDisconnected", () => {
    const host = createMockHost()
    const listener = new ExternalListenerController(host)
    const cleanup1 = vi.fn()
    const cleanup2 = vi.fn()
    const register2 = vi.fn(() => cleanup2)

    listener.attach(() => cleanup1)
    expect(cleanup1).not.toHaveBeenCalled()

    listener.attach(register2)
    expect(cleanup1).toHaveBeenCalledTimes(1)
    expect(register2).toHaveBeenCalledTimes(1)

    // sync(true) when already attached is a no-op
    listener.sync(true, register2)
    expect(register2).toHaveBeenCalledTimes(1)

    // sync(false) detaches current cleanup
    listener.sync(false, register2)
    expect(cleanup2).toHaveBeenCalledTimes(1)

    // sync(true) re-attaches and hostDisconnected detaches automatically
    const cleanup3 = vi.fn()
    listener.sync(true, () => cleanup3)
    host.disconnect()
    expect(cleanup3).toHaveBeenCalledTimes(1)
  })
})
