import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

import { nativeImage } from "electron"

import { readCover, type Cover } from "./epub/index.ts"

const THUMBNAIL_WIDTH = 480
const THUMBNAIL_QUALITY = 85

/** A smaller copy for the grid, or null for a type that Electron cannot decode, such as WebP. */
const shrink = ({ bytes }: Cover): Cover | null => {
  const image = nativeImage.createFromBuffer(bytes)
  if (image.isEmpty()) return null
  const small =
    image.getSize().width > THUMBNAIL_WIDTH
      ? image.resize({ width: THUMBNAIL_WIDTH, quality: "best" })
      : image
  return { bytes: small.toJPEG(THUMBNAIL_QUALITY), type: "image/jpeg" }
}

/** The covers that the page shows, by the contents key of their book. A key is for one version of a
 * book, so a cover that was read once never goes stale. */
export class Covers {
  private readonly folder: string
  private readonly pathOf: (key: string) => string | undefined
  private readonly running = new Map<string, Promise<Cover>>()

  public constructor(
    folder: string,
    pathOf: (key: string) => string | undefined,
  ) {
    this.folder = folder
    this.pathOf = pathOf
  }

  public full(key: string): Promise<Cover> {
    const bookPath = this.pathOf(key)
    if (!bookPath) throw new Error("No book has this cover.")
    return readCover(bookPath)
  }

  public thumbnail(key: string): Promise<Cover> {
    const running = this.running.get(key)
    if (running) return running
    const thumbnail = this.findThumbnail(key).finally(() =>
      this.running.delete(key),
    )
    this.running.set(key, thumbnail)
    return thumbnail
  }

  private async findThumbnail(key: string): Promise<Cover> {
    const file = path.join(this.folder, `${key}.jpg`)
    try {
      return { bytes: await readFile(file), type: "image/jpeg" }
    } catch {
      // It was never made, or the user emptied the folder.
    }
    const cover = await this.full(key)
    const small = shrink(cover)
    if (!small) return cover
    await mkdir(this.folder, { recursive: true })
    await writeFile(file, small.bytes)
    return small
  }
}
