import type { ReactElement } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"

import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section"
import { Button } from "@/components/ui/button"

export const UpdatesPanel = (): ReactElement => {
  const version = useQuery({
    queryKey: ["version"],
    queryFn: () => window.api.getVersion(),
  }).data
  const check = useMutation({ mutationFn: () => window.api.checkForUpdates() })

  return (
    <SettingsSection title="Updates">
      <SettingsCard>
        <SettingsRow
          title={version ? `Ferry ${version}` : "Ferry"}
          description="Checks only when you ask."
          action={
            <Button
              variant="outline"
              size="lg"
              disabled={check.isPending}
              // Without this, the button loses the focus, and it does not come back after the dialog.
              focusableWhenDisabled
              className="data-disabled:opacity-50"
              onClick={() => check.mutate()}
            >
              Check for Updates…
            </Button>
          }
        />
      </SettingsCard>
    </SettingsSection>
  )
}
