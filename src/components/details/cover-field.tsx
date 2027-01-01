import { useEffect, useRef, useState, type ReactElement } from "react"
import { ImageUpIcon, Loader2Icon } from "lucide-react"
import type { Book } from "@shared/domain"

import { droppedPicture, pastedPicture, type Picture } from "@/lib/fit-cover"
import { useLiveRef } from "@/lib/use-live-ref"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"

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
  value,
  isDownloading,
  problem,
  onPicture,
}: {
  book: Book
  /** The address of the new cover, or nothing. */
  value: string
  isDownloading: boolean
  problem: string | null
  onPicture: (picture: Picture) => void
}): ReactElement => {
  const input = useRef<HTMLInputElement>(null)
  const [isOver, setOver] = useState(false)

  const takePaste = useLiveRef((event: ClipboardEvent): void => {
    if (document.body.hasAttribute("data-scrim-open")) return
    const picture = event.clipboardData && pastedPicture(event.clipboardData)
    if (!picture) return
    event.preventDefault()
    onPicture(picture)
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
          onPicture(droppedPicture(event.dataTransfer))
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
          if (file) onPicture(file)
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
