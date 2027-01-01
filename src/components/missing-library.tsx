import type { ReactElement } from "react"
import { FolderXIcon } from "lucide-react"

import { useChangeFolder } from "@/lib/change-folder"
import { BlankPage } from "@/components/blank-page"
import { Button } from "@/components/ui/button"

/** The Library folder is gone, as on a disk that is not connected, or macOS keeps it closed. The app
 * never makes it again. */
export const MissingLibrary = ({
  folder,
  problem,
}: {
  folder: string
  problem: string
}): ReactElement => {
  const change = useChangeFolder("library")

  return (
    <BlankPage
      icon={FolderXIcon}
      title="Your Library cannot be opened"
      description={
        <>
          <span className="block pb-1 wrap-anywhere text-foreground select-text">
            {folder}
          </span>
          {problem}
        </>
      }
    >
      {change.data?.problem && (
        <p role="alert" className="max-w-sm text-sm text-destructive">
          {change.data.problem}
        </p>
      )}
      <Button
        variant="outline"
        className="mt-2"
        disabled={change.isPending}
        onClick={() => change.mutate()}
      >
        Choose another folder…
      </Button>
    </BlankPage>
  )
}
