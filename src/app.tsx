import { useState, type ReactElement } from "react"
import { BookOpenIcon } from "lucide-react"

import { useShortcut } from "@/lib/shortcuts"
import { useAppliedTheme } from "@/lib/theme"
import { SettingsDialog } from "@/components/settings/settings-dialog"
import { StatusBar } from "@/components/status-bar"
import { Toolbar } from "@/components/toolbar"

export const App = (): ReactElement => {
  const [isSettingsOpen, setSettingsOpen] = useState(false)
  useAppliedTheme()
  useShortcut("openSettings", () => setSettingsOpen(true))

  return (
    <div className="flex h-screen flex-col bg-page-surface">
      <Toolbar onOpenSettings={() => setSettingsOpen(true)} />
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <BookOpenIcon
          aria-hidden="true"
          className="size-8 text-muted-foreground"
          strokeWidth={1.25}
        />
        <h1 className="text-lg font-medium">No books yet</h1>
      </main>
      <StatusBar />
      <SettingsDialog isOpen={isSettingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
