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

/** The picture in a drop or a paste. A paste that also has text is one of the text. */
export const pictureIn = ({ files, types }: DataTransfer): File | undefined =>
  types.includes("text/plain")
    ? undefined
    : Array.from(files).find(
        (file) => file.type.startsWith("image/") || isHeic(file),
      )
