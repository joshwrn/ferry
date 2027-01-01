import { expect, it } from "vitest"

import { reasonOf } from "./reason"

it("leaves out what Electron adds to an error from main", () => {
  const fromMain = new Error(
    "Error invoking remote method 'theme:set': EpubError: The disk is full.",
  )

  expect(reasonOf(fromMain)).toBe("The disk is full.")
  expect(reasonOf(new Error("The disk is full."))).toBe("The disk is full.")
})
