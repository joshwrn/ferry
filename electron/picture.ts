import { createHash } from "node:crypto"

/** More than any cover, and little enough to hold in memory. */
const MAX_SIZE = 50 * 2 ** 20

const TIMEOUT = 20_000

/** Not `file:`, which would read any file of the Mac. */
const PROTOCOLS = ["https:", "http:", "data:"]

/** The second is what a website says of a file that it knows nothing about. */
const PICTURE_TYPE = /^(image\/|(application|binary)\/octet-stream)/

/** The MD5 of each picture that says "image not available", which Google gives for a book without a cover.
 * calibre has the same list. */
const NO_COVER_HASHES = [
  "0de4383ebad0adad5eeb8975cd796657",
  "a64fa89d7ebc97075c1d363fc5fea71f",
]

export type Fetch = (address: string, init: RequestInit) => Promise<Response>

/** Gets a picture from a website. Only the page finds out whether it is one that the app can read. */
export const downloadPicture = async (
  address: string,
  fetchFromWeb: Fetch,
): Promise<Uint8Array> => {
  const { protocol } = new URL(address)
  if (!PROTOCOLS.includes(protocol))
    throw new Error(`A picture cannot come from ${protocol}`)
  // Many pages hold a small picture in its own address, which Chromium's `net` does not read.
  const get = protocol === "data:" ? fetch : fetchFromWeb
  const { ok, status, body, headers } = await get(address, {
    credentials: "omit",
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (!ok || !body) throw new Error(`The website answered ${status}.`)
  const type = headers.get("content-type") ?? ""
  if (!PICTURE_TYPE.test(type)) {
    await body.cancel()
    throw new Error(`This is not a picture, but ${type}.`)
  }
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body) {
    size += chunk.length
    if (size > MAX_SIZE) throw new Error("The picture is too large.")
    chunks.push(chunk)
  }
  const picture = Buffer.concat(chunks)
  if (NO_COVER_HASHES.includes(createHash("md5").update(picture).digest("hex")))
    throw new Error("The website has no cover of this book.")
  return picture
}
