import type { ReactElement } from "react"
import type { Side } from "@shared/domain"

import { useChangeFolder } from "@/lib/change-folder"
import { useShelf } from "@/lib/shelf"
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section"
import { Button } from "@/components/ui/button"

const FolderRow = ({
  side,
  title,
  description,
}: {
  side: Side
  title: string
  description: string
}): ReactElement => {
  const change = useChangeFolder(side)

  return (
    <SettingsRow
      title={title}
      description={description}
      action={
        <Button
          variant="outline"
          size="lg"
          aria-label={`Choose the ${title} folder`}
          disabled={change.isPending}
          onClick={() => change.mutate()}
        >
          Choose…
        </Button>
      }
    >
      {change.data?.problem && (
        <p role="alert" className="text-sm text-destructive">
          {change.data.problem}
        </p>
      )}
    </SettingsRow>
  )
}

export const FoldersPanel = (): ReactElement | null => {
  const shelf = useShelf().data
  if (!shelf?.libraryFolder) return null

  return (
    <SettingsSection title="Folders">
      <SettingsCard>
        <FolderRow
          side="library"
          title="Library"
          description={shelf.libraryFolder}
        />
        <FolderRow
          side="kindle"
          title="Kindle"
          description={
            shelf.kindle.folder ?? "Where KOReader finds your books."
          }
        />
      </SettingsCard>
      <p className="px-1 text-xs text-muted-foreground">
        Choosing another folder moves no books. The app only looks there from
        then on.
      </p>
    </SettingsSection>
  )
}
