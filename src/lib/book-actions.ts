import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { needsSending, type Book } from "@shared/domain"

import { useAddBooks } from "@/lib/add-books"
import { countBooks } from "@/lib/count-books"
import type { Editor } from "@/lib/editor"
import type { Selection } from "@/lib/selection"
import { useSendBooks } from "@/lib/send-books"
import { fetchShelf } from "@/lib/shelf"
import { useLiveRef } from "@/lib/use-live-ref"
import type { Question } from "@/components/confirm-dialog"

export type BookAction = () => void

/** What can be done with the selected books. Null is what cannot be done now. */
export type BookActions = {
  showInFinder: BookAction | null
  send: BookAction | null
  replace: BookAction | null
  addToLibrary: BookAction | null
  trash: BookAction | null
}

const idsOf = (books: Book[]): number[] => books.map(({ id }) => id)

const nameOf = (books: Book[]): string =>
  books.length === 1 && books[0]
    ? `“${books[0].name}”`
    : countBooks(books.length)

export const useBookActions = (
  { books, moveOff, select }: Selection,
  isConnected: boolean,
  editor: Pick<Editor, "form" | "saveChanges">,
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
  const trashBooks = useMutation({
    mutationFn: (ids: number[]) => window.api.trashBooks(ids),
  })

  const onlyOnKindle = books.filter(({ state }) => state === "onlyOnKindle")
  const inLibrary = books.filter(({ state }) => state !== "onlyOnKindle")
  const unsent = books.filter(needsSending)
  const readable = onlyOnKindle.filter(({ problem }) => problem === null)
  const single = books.length === 1 ? books[0] : undefined

  const showInFinder = (book: Book): void =>
    void window.api.showInFinder(book.id)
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
      showInFinder: canReach ? () => showInFinder(single) : null,
      send: isConnected && unsent.length > 0 ? send : null,
      replace:
        isConnected && single?.state === "otherEdition"
          ? () => askToReplace(single)
          : null,
      addToLibrary: isConnected && readable.length > 0 ? addToLibrary : null,
      trash: inLibrary.length > 0 ? askToTrash : null,
    },
    question,
    isAsking,
    closeQuestion: () => setAsking(false),
  }
}
