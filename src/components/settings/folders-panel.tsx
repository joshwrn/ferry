import type { ReactElement } from "react"

import { useChangeLibraryFolder } from "@/lib/library-folder"
import { useShelf } from "@/lib/shelf"
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section"
import { Button } from "@/components/ui/button"

export const FoldersPanel = (): ReactElement | null => {
  const folder = useShelf().data?.libraryFolder
  const change = useChangeLibraryFolder()
  if (!folder) return null

  return (
    <SettingsSection title="Folders">
      <SettingsCard>
        <SettingsRow
          title="Library"
          description={folder}
          action={
            <Button
              variant="outline"
              size="lg"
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
      </SettingsCard>
      <p className="px-1 text-xs text-muted-foreground">
        Choosing another folder moves no books. The app only looks there from
        then on.
      </p>
    </SettingsSection>
  )
}
