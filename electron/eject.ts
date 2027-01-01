import { execFile } from "node:child_process"
import { promisify } from "node:util"

const run = promisify(execFile)

/** Takes a disk out, so that it is safe to pull the cable. */
export const ejectVolume = async (volume: string): Promise<void> => {
  try {
    await run("/usr/sbin/diskutil", ["eject", volume])
  } catch (error) {
    console.error(error)
    throw new Error(
      "The Kindle is in use by another program. Close that, and try again.",
    )
  }
}
