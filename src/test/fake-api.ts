import type { Api } from "@shared/ipc"

/** Puts a `window.api` in place that gives these answers. Any other call fails the test. */
export const fakeApi = (answers: Partial<Api>): void => {
  window.api = new Proxy(answers, {
    get: (target, name: keyof Api) =>
      target[name] ??
      (() => Promise.reject(new Error(`The test has no answer for ${name}`))),
  }) as Api
}
