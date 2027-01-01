import type { ReactElement } from "react"

import { AppearancePanel } from "@/components/settings/appearance-panel"
import { FoldersPanel } from "@/components/settings/folders-panel"
import { UpdatesPanel } from "@/components/settings/updates-panel"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export const SettingsDialog = ({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}): ReactElement => (
  <Dialog open={isOpen} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[calc(100%-3rem)] gap-6 overflow-y-auto p-6 sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Settings</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-10">
        <FoldersPanel />
        <AppearancePanel />
        <UpdatesPanel />
      </div>
    </DialogContent>
  </Dialog>
)
