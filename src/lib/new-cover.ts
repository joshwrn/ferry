import { useState, type RefObject } from "react"
import { useMutation } from "@tanstack/react-query"
import type { Book, CoverType } from "@shared/domain"

import { SAVE_KEY } from "@/lib/editor"
import { fitCover, type Picture } from "@/lib/fit-cover"
import { reasonOf } from "@/lib/reason"
import { toast } from "@/components/ui/toast"

/** The picture that a book is waiting for. It is not in the hook, because the user can leave the book and
 * come back to it before the picture is there. */
const awaited = new Map<number, Picture>()

const download = async (address: string): Promise<File> =>
  new File([new Uint8Array(await window.api.downloadPicture(address))], "cover")

const coverFrom = async (
  picture: Picture,
  type: CoverType,
): Promise<string> => {
  if (picture instanceof File) return fitCover(picture, type)
  if (picture.length === 0) throw new Error("Drop a picture here.")
  for (const address of picture) {
    const cover = await download(address)
      .then((file) => fitCover(file, type))
      .catch(() => null)
    if (cover) return cover
  }
  throw new Error(
    "This picture could not be downloaded. Choose another one, or save it first and drop the file here.",
  )
}

export type NewCover = {
  /** Makes a cover from a picture. The last picture wins, and not the one that took longest. */
  make: (picture: Picture, type: CoverType) => Promise<void>
  /** Forgets the picture that is on its way. */
  cancel: () => void
  isDownloading: boolean
  problem: string | null
}

/** Makes new covers for a book. */
export const useNewCover = (
  { id, name }: Book,
  hasLeft: RefObject<boolean>,
  onMade: (cover: string) => void,
): NewCover => {
  const [problem, setProblem] = useState<string | null>(null)
  const { mutateAsync, reset, isPending, variables } = useMutation({
    // So that the window does not close meanwhile.
    mutationKey: SAVE_KEY,
    mutationFn: async ({
      picture,
      type,
    }: {
      picture: Picture
      type: CoverType
    }) => {
      awaited.set(id, picture)
      setProblem(null)
      const made = await coverFrom(picture, type).then(
        (cover) => ({ cover, problem: null }),
        (error: unknown) => ({ cover: null, problem: reasonOf(error) }),
      )
      if (awaited.get(id) !== picture) return
      awaited.delete(id)
      setProblem(made.problem)
      if (made.cover !== null) onMade(made.cover)
      else if (hasLeft.current)
        toast.add({
          type: "error",
          title: `“${name}” did not get its new cover`,
          description: made.problem,
        })
    },
  })

  return {
    make: (picture, type) => mutateAsync({ picture, type }),
    cancel: () => {
      awaited.delete(id)
      setProblem(null)
      reset()
    },
    isDownloading: isPending && !(variables.picture instanceof File),
    problem,
  }
}
