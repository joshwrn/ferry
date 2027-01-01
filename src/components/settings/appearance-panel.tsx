import type { ReactElement } from "react"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { CheckIcon } from "lucide-react"
import type { Theme } from "@shared/domain"

import {
  useSetTheme,
  useSetTransparency,
  useTheme,
  useTransparency,
} from "@/lib/theme"
import { cn } from "@/lib/utils"
import {
  SETTINGS_TILE,
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section"
import { ThemePreview } from "@/components/settings/theme-preview"
import { Switch } from "@/components/ui/switch"

const THEME_CHOICES: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

export const AppearancePanel = (): ReactElement => {
  // Neither shows a choice until the stored value is read. A guess would show one and then change it.
  const theme = useTheme().data ?? null
  const setTheme = useSetTheme()
  const isTransparent = useTransparency().data
  const setTransparency = useSetTransparency()

  return (
    <SettingsSection title="Appearance">
      <RadioGroup<Theme | null>
        aria-label="Theme"
        value={theme}
        onValueChange={(value) => value && setTheme.mutate(value)}
        className="grid grid-cols-3 gap-3"
      >
        {THEME_CHOICES.map(({ value, label }) => (
          <Radio.Root
            key={value}
            value={value}
            className={cn(SETTINGS_TILE, "flex flex-col gap-2 rounded-2xl p-2")}
          >
            <ThemePreview theme={value} />
            <span className="flex h-5 w-full items-center justify-between px-1.5 text-sm font-medium">
              {label}
              <Radio.Indicator>
                <CheckIcon className="animate-check-pop size-4" />
              </Radio.Indicator>
            </span>
          </Radio.Root>
        ))}
      </RadioGroup>
      <SettingsCard>
        <SettingsRow
          title="Transparent window"
          description="The desktop shows through the page."
          action={
            <Switch
              aria-label="Transparent window"
              checked={isTransparent === true}
              disabled={isTransparent === undefined}
              onCheckedChange={(isOn) => setTransparency.mutate(isOn)}
            />
          }
        />
      </SettingsCard>
    </SettingsSection>
  )
}
