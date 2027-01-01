import type { CoverType } from "@shared/domain"

/** A larger cover only makes the book larger. */
const MAX_WIDTH = 1600
const MAX_HEIGHT = 2400

const QUALITY = 0.9

const isHeic = ({ name, type }: File): boolean =>
  /hei[cf]$/i.test(type) || /\.hei[cf]$/i.test(name)

const decode = async (file: File): Promise<ImageBitmap> => {
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error(
      isHeic(file)
        ? "The app cannot read HEIC pictures. Export it as a JPEG in Preview first."
        : "The app cannot read this picture. A JPEG or a PNG works.",
    )
  }
}

/** Turns any picture that Chromium can read into a cover of the type that the book needs, and gives it as
 * a `data:` address. */
export const fitCover = async (
  file: File,
  type: CoverType,
): Promise<string> => {
  const picture = await decode(file)
  const scale = Math.min(
    1,
    MAX_WIDTH / picture.width,
    MAX_HEIGHT / picture.height,
  )
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  const context = canvas.getContext("2d")
  if (!context) throw new Error("The app cannot draw this picture.")
  // A JPEG has no transparency, and would show it as black.
  context.fillStyle = "white"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = "high"
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return canvas.toDataURL(type, QUALITY)
}

const fileIn = ({ files }: DataTransfer): File | undefined =>
  Array.from(files).find(
    (file) => file.type.startsWith("image/") || isHeic(file),
  )

/** The picture of a paste. A paste that also has text is one of the text, unless the text is only the
 * address of the picture, which Safari adds. */
export const pastedPicture = (data: DataTransfer): File | undefined => {
  const text = data.getData("text/plain")
  return text === "" || /^https?:\/\/\S+$/.test(text) ? fileIn(data) : undefined
}

/** A picture as a file, or the addresses on a website where it can be, the best one first. */
export type Picture = File | string[]

export const droppedPicture = (data: DataTransfer): Picture => {
  const image = new DOMParser()
    .parseFromString(data.getData("text/html"), "text/html")
    .querySelector("img")
  // The first is what the user sees, where the `src` can be a small or an empty picture until the page has
  // loaded. But for a picture that is a link, the first is where the link goes.
  const addresses = [data.getData("URL"), image?.getAttribute("src") ?? ""]
  return (
    fileIn(data) ??
    [...new Set(addresses)].filter((address) => URL.canParse(address))
  )
}
