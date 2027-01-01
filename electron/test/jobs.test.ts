import { setTimeout as wait } from "node:timers/promises"

import { expect, it } from "vitest"

import { runJob } from "../jobs.ts"

it("runs one job after another, also after one that fails", async () => {
  const steps: string[] = []
  const job = (name: string, time: number) => async (): Promise<string> => {
    steps.push(`${name} starts`)
    await wait(time)
    steps.push(`${name} ends`)
    if (name === "b") throw new Error("b fails")
    return name
  }

  const results = await Promise.allSettled([
    runJob(job("a", 20)),
    runJob(job("b", 5)),
    runJob(job("c", 0)),
  ])

  expect(steps).toEqual(
    ["a", "b", "c"].flatMap((name) => [`${name} starts`, `${name} ends`]),
  )
  expect(results.map(({ status }) => status)).toEqual([
    "fulfilled",
    "rejected",
    "fulfilled",
  ])
})
