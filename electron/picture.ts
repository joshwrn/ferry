/** More than any cover, and little enough to hold in memory. */
const MAX_SIZE = 50 * 2 ** 20

const TIMEOUT = 20_000

/** Not `file:`, which would read any file of the Mac. */
const PROTOCOLS = ["https:", "http:", "data:"]

type Fetch = (address: string, init: RequestInit) => Promise<Response>

const download = async (
  address: string,
  fetchFromWeb: Fetch,
): Promise<Uint8Array> => {
  const { protocol } = new URL(address)
  if (!PROTOCOLS.includes(protocol))
    throw new Error(`A picture cannot come from ${protocol}`)
  // Many pages hold a small picture in its own address, which Chromium's `net` does not read.
  const get = protocol === "data:" ? fetch : fetchFromWeb
  const { ok, status, body } = await get(address, {
    credentials: "omit",
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (!ok || !body) throw new Error(`The website answered ${status}.`)
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body) {
    size += chunk.length
    if (size > MAX_SIZE) throw new Error("The picture is too large.")
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/** Gets a picture from a website. What comes back can be anything, and only the page finds out whether it
 * is a picture. */
export const downloadPicture = async (
  address: string,
  fetchFromWeb: Fetch,
): Promise<Uint8Array> => {
  try {
    return await download(address, fetchFromWeb)
  } catch (error) {
    console.error(error)
    throw new Error(
      "This picture could not be downloaded. Save it first, then drop the file here.",
    )
  }
}
