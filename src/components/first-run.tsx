import { useState, type ReactElement } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { LibraryBigIcon } from "lucide-react"
import type { FolderOffer } from "@shared/domain"

import { useAddBooks } from "@/lib/add-books"
import { BlankPage } from "@/components/blank-page"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"

/** Asks where the books live. It shows until there is a Library. */
export const FirstRun = (): ReactElement | null => {
  const setup = useQuery({
    queryKey: ["setup"],
    queryFn: () => window.api.getSetup(),
  }).data
  const [chosen, setChosen] = useState<FolderOffer | null>(null)
  const [isCopying, setIsCopying] = useState(true)
  const addBooks = useAddBooks()

  const choose = useMutation({
    mutationFn: async () => {
      const offer = await window.api.chooseFolder("library")
      if (offer) setChosen(offer)
    },
  })
  const start = useMutation({
    mutationFn: async () => {
      await window.api.acceptFolder("library")
      if (setup?.hasCalibreLibrary && isCopying)
        addBooks.mutate(() => window.api.addFromCalibre())
    },
  })

  if (!setup) return null
  const { path, problem } = chosen ?? setup.offer

  return (
    <BlankPage
      icon={LibraryBigIcon}
      title="Where should your books live?"
      description="Each book gets a folder of its own in here, under its author."
    >
      <div className="mt-3 flex w-full max-w-sm flex-col gap-3 text-left text-sm">
        <div className="flex items-center gap-3 rounded-full border border-input py-1.5 pr-1.5 pl-4 dark:bg-input/45">
          <span className="min-w-0 flex-1 truncate select-text" title={path}>
            {path}
          </span>
          <Button
            variant="outline"
            disabled={choose.isPending}
            onClick={() => choose.mutate()}
          >
            Choose…
          </Button>
        </div>
        {problem && (
          <p role="alert" className="px-1 text-destructive">
            {problem}
          </p>
        )}
        {setup.hasCalibreLibrary && (
          <label className="flex items-center gap-2.5 px-1">
            <Checkbox checked={isCopying} onCheckedChange={setIsCopying} />
            Copy in your books from calibre
          </label>
        )}
      </div>
      <Button
        size="lg"
        className="mt-3 px-5"
        disabled={problem !== null || start.isPending}
        onClick={() => start.mutate()}
      >
        Create Library
      </Button>
    </BlankPage>
  )
}
