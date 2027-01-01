import { useEffect, useRef, useState, type ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import { ImageUpIcon, Loader2Icon } from "lucide-react"
import type { Book, CoverType } from "@shared/domain"

import { droppedPicture, fitCover, pastedPicture } from "@/lib/fit-cover"
import { reasonOf } from "@/lib/reason"
import { useLiveRef } from "@/lib/use-live-ref"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"

const download = async (address: string): Promise<File> =>
  new File([new Uint8Array(await window.api.downloadPicture(address))], "cover")

const canTake = ({ types }: DataTransfer): boolean =>
  types.includes("Files") || types.includes("text/uri-list")

const Prompt = ({
  isOver,
  isDownloading,
}: {
  isOver: boolean
  isDownloading: boolean
}): ReactElement => {
  if (isDownloading && !isOver)
    return (
      <>
        <Loader2Icon className="size-5 animate-spin" strokeWidth={1.5} />
        Downloading…
      </>
    )
  return (
    <>
      <ImageUpIcon className="size-5" strokeWidth={1.5} />
      {isOver ? "Drop it here" : "Choose, drop or paste a picture"}
    </>
  )
}

/** The cover of the book, which a new picture can take the place of: dropped on it, pasted, or chosen. */
export const CoverField = ({
  book,
  type,
  value,
  onChange,
}: {
  book: Book
  /** What a new cover must be. */
  type: CoverType
  /** The address of the new cover, or nothing. */
  value: string
  onChange: (cover: string) => void
}): ReactElement => {
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef<File | string>(null)
  const [isOver, setOver] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const fit = useMutation({
    /** A file, or the address of a picture on a website. */
    mutationFn: async (picture: File | string) => {
      latest.current = picture
      const fit = async (): Promise<string> =>
        fitCover(
          typeof picture === "string" ? await download(picture) : picture,
          type,
        )
      const fitted = await fit().then(
        (cover) => ({ cover, problem: null }),
        (error: unknown) => ({ cover: null, problem: reasonOf(error) }),
      )
      // A larger picture that came before this one can take longer.
      if (latest.current !== picture) return
      setProblem(fitted.problem)
      if (fitted.cover) onChange(fitted.cover)
    },
  })

  const isDownloading = fit.isPending && typeof fit.variables === "string"

  const takePaste = useLiveRef((event: ClipboardEvent): void => {
    if (document.body.hasAttribute("data-scrim-open")) return
    const picture = event.clipboardData && pastedPicture(event.clipboardData)
    if (!picture) return
    event.preventDefault()
    fit.mutate(picture)
  })
  useEffect(() => {
    // On the document, because the focus can be on the book in the grid.
    const paste = (event: ClipboardEvent): void => takePaste.current(event)
    document.addEventListener("paste", paste)
    return () => document.removeEventListener("paste", paste)
  }, [takePaste])

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-label="Change the cover"
        className="group relative w-36 rounded-md outline-offset-3 *:pointer-events-none"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          if (!canTake(event.dataTransfer)) return
          // The page around it then does not take the file as a book.
          event.preventDefault()
          event.dataTransfer.dropEffect = "copy"
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          const picture = droppedPicture(event.dataTransfer)
          if (picture) fit.mutate(picture)
          else setProblem("Drop a picture here.")
        }}
      >
        <BookCover book={book} newCover={value} className="shadow-md" />
        <span
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-1.5 rounded-md bg-black/60 p-3 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
            isDownloading && "opacity-100",
            isOver && "opacity-100 ring-2 ring-white/70 ring-inset",
          )}
        >
          <Prompt isOver={isOver} isDownloading={isDownloading} />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Choose a picture"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? []
          if (file) fit.mutate(file)
          // The same file can then be chosen again.
          event.target.value = ""
        }}
      />
      {problem && (
        <p
          role="alert"
          className="text-center text-xs text-pretty text-destructive"
        >
          {problem}
        </p>
      )}
    </div>
  )
}
