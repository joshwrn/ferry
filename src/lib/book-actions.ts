import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  isIncomplete,
  needsSending,
  type Book,
  type Shelf,
} from "@shared/domain"

import { useAddBooks } from "@/lib/add-books"
import { countBooks } from "@/lib/count-books"
import type { Editor } from "@/lib/editor"
import { useFillIn } from "@/lib/fill-in"
import type { Selection } from "@/lib/selection"
import { useSendBooks } from "@/lib/send-books"
import { fetchShelf } from "@/lib/shelf"
import { useLiveRef } from "@/lib/use-live-ref"
import type { Question } from "@/components/confirm-dialog"

export type BookAction = () => void

/** What can be done with the selected books. Null is what cannot be done now. */
export type BookActions = Record<
  | "openInDefaultApp"
  | "showInFinder"
  | "findOnGoodreads"
  | "send"
  | "replace"
  | "addToLibrary"
  | "lookUp"
  | "fillIn"
  | "trash",
  BookAction | null
>

const idsOf = (books: Book[]): number[] => books.map(({ id }) => id)

const nameOf = (books: Book[]): string =>
  books.length === 1 && books[0]
    ? `“${books[0].name}”`
    : countBooks(books.length)

export const useBookActions = (
  { books, moveOff, select }: Selection,
  { kindle: { isConnected }, hasCalibre }: Pick<Shelf, "kindle" | "hasCalibre">,
  editor: Pick<Editor, "form" | "open" | "isOpen" | "saveChanges">,
  onLookUp: (id: number) => void,
): {
  actions: BookActions
  question: Question | null
  isAsking: boolean
  closeQuestion: () => void
} => {
  const [question, setQuestion] = useState<Question | null>(null)
  const [isAsking, setAsking] = useState(false)
  const ask = (next: Question): void => {
    setQuestion(next)
    setAsking(true)
  }
  const queryClient = useQueryClient()
  const latestBooks = useLiveRef(books)
  const addBooks = useAddBooks()
  const sendBooks = useSendBooks(editor.saveChanges)
  const fillIn = useFillIn()
  const trashBooks = useMutation({
    mutationFn: (ids: number[]) => window.api.trashBooks(ids),
  })

  const openInDefaultApp = useMutation({
    mutationFn: async (book: Book) => {
      // So that the other app shows what the user has just typed.
      if (await editor.saveChanges()) await window.api.openBook(book.id)
    },
  })

  const onlyOnKindle = books.filter(({ state }) => state === "onlyOnKindle")
  const inLibrary = books.filter(({ state }) => state !== "onlyOnKindle")
  const unsent = books.filter(needsSending)
  const readable = onlyOnKindle.filter(({ problem }) => problem === null)
  const single = books.length === 1 ? books[0] : undefined
  const editable = inLibrary.filter(
    ({ problem, lock }) => problem === null && lock === null,
  )
  const incomplete = editable.filter(isIncomplete)

  const showInFinder = (book: Book): void =>
    void window.api.showInFinder(book.id)
  const findOnGoodreads = useMutation({
    mutationFn: async (book: Book) => {
      // The search is for the title in the book, and the user can just have put that right.
      if (await editor.saveChanges()) await window.api.findOnGoodreads(book.id)
    },
  })
  const send = (): void =>
    sendBooks.mutate(() => window.api.sendToKindle(idsOf(unsent)))
  const addToLibrary = (): void =>
    addBooks.mutate(async () => {
      const before = await fetchShelf(queryClient)
      const result = await window.api.addFromKindle(idsOf(readable))
      const after = await fetchShelf(queryClient)

      // The copy in the Library is a new book to the page. The user was at this one and may want to edit
      // it now, unless they have gone to another one meanwhile.
      const [copy, second] = after.books.filter(
        ({ id }) => !idsOf(before.books).includes(id),
      )
      const isStillHere = latestBooks.current.every(({ id }) =>
        idsOf(readable).includes(id),
      )
      if (copy && !second && isStillHere) select(copy.id)
      return result
    })
  const lookUp = async (book: Book): Promise<void> => {
    if (!editor.isOpen) editor.open()
    // The search is for what the book says, and the user can just have put that right.
    if (await editor.saveChanges()) onLookUp(book.id)
  }
  const askToReplace = (book: Book): void =>
    ask({
      title: `Replace ${nameOf([book])} on your Kindle?`,
      description:
        "The Kindle has another edition of this book. Your place in it may move.",
      action: "Replace",
      onConfirm: () =>
        sendBooks.mutate(() => window.api.replaceOnKindle(book.id)),
    })
  const askToTrash = (): void =>
    ask({
      title: `Move ${nameOf(inLibrary)} to the Trash?`,
      description: "Nothing is lost until you empty the Trash.",
      action: "Move to Trash",
      onConfirm: () => {
        editor.form.current?.discard()
        moveOff(inLibrary)
        trashBooks.mutate(idsOf(inLibrary))
      },
    })

  const canReach = single && (isConnected || single.state !== "onlyOnKindle")
  return {
    actions: {
      openInDefaultApp: canReach ? () => openInDefaultApp.mutate(single) : null,
      showInFinder: canReach ? () => showInFinder(single) : null,
      findOnGoodreads: single ? () => findOnGoodreads.mutate(single) : null,
      send: isConnected && unsent.length > 0 ? send : null,
      replace:
        isConnected && single?.state === "otherEdition"
          ? () => askToReplace(single)
          : null,
      addToLibrary: isConnected && readable.length > 0 ? addToLibrary : null,
      lookUp:
        hasCalibre && single && editable.length > 0
          ? () => void lookUp(single)
          : null,
      fillIn:
        hasCalibre && incomplete.length > 0 && !fillIn.isPending
          ? () => fillIn.mutate(idsOf(incomplete))
          : null,
      trash: inLibrary.length > 0 ? askToTrash : null,
    },
    question,
    isAsking,
    closeQuestion: () => setAsking(false),
  }
}
