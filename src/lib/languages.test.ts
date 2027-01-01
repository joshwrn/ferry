import { expect, it } from "vitest"

import { languagesWith } from "./languages"

it("lists languages that have a name, and the one of the book in any case", () => {
  const nameless = (current: string): string[] =>
    languagesWith(current)
      .filter(({ code, name }) => name === code)
      .map(({ code }) => code)

  expect(languagesWith("")).toContainEqual({ code: "en", name: "English" })
  expect(nameless("")).toEqual([])
  expect(nameless("qqq")).toEqual(["qqq"])
})
