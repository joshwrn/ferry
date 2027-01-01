import { describe, expect, it, vi } from "vitest"

import { downloadPicture } from "../picture.ts"

const ADDRESS = "https://example.com/cover.png"

const answer = (
  body: ConstructorParameters<typeof Response>[0],
  { status = 200, type = "image/png" } = {},
) =>
  vi.fn(
    async () =>
      new Response(body, { status, headers: { "content-type": type } }),
  )

/** A website that never stops sending. */
const endless = (): ReadableStream<Uint8Array> =>
  new ReadableStream({
    pull: (controller) => controller.enqueue(new Uint8Array(2 ** 20)),
  })

describe("A picture from a website", () => {
  it("is downloaded without the cookies of anyone", async () => {
    const web = answer(new Uint8Array([1, 2, 3]))

    expect([...(await downloadPicture(ADDRESS, web))]).toEqual([1, 2, 3])
    expect(web).toHaveBeenCalledExactlyOnceWith(ADDRESS, {
      credentials: "omit",
      signal: expect.any(AbortSignal),
    })
  })

  it("can be in its own address", async () => {
    const web = answer(null)

    expect([
      ...(await downloadPicture("data:image/png;base64,AQID", web)),
    ]).toEqual([1, 2, 3])
    expect(web).not.toHaveBeenCalled()
  })

  it.each(["file:///etc/hosts", "cover:1", "not an address"])(
    "is not read from %s",
    async (address) => {
      const web = answer("secret")

      await expect(downloadPicture(address, web)).rejects.toThrow()
      expect(web).not.toHaveBeenCalled()
    },
  )

  it.each([
    ["is refused", () => answer("no", { status: 403 })],
    ["is a page", () => answer("<html>", { type: "text/html" })],
    ["does not end", () => answer(endless())],
  ])("is not one when what comes %s", async (_what, web) => {
    await expect(downloadPicture(ADDRESS, web())).rejects.toThrow()
  })

  it("can come from a website that does not know what it is", async () => {
    const web = answer("x", { type: "binary/octet-stream" })
    expect(await downloadPicture(ADDRESS, web)).toHaveLength(1)
  })
})
