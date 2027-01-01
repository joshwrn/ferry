import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"
import { expect } from "vitest"
import type { Shelf } from "@shared/domain"

import { App } from "@/app"
import { createQueryClient } from "@/lib/query-client"
import { Toaster } from "@/components/ui/toast"
import { installFakeApi } from "@/test/fake-api"

/** What the page shows once main has answered: the books, or the heading of a page without them. */
const pageContent = (): HTMLElement | null =>
  screen.queryAllByRole("option")[0] ??
  screen.queryByRole("heading", { level: 1 })

/** Opens the whole page on a fake of main. */
export const openApp = async (
  shelf: Shelf,
): Promise<ReturnType<typeof installFakeApi> & { user: UserEvent }> => {
  const main = installFakeApi(shelf)
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Toaster>
        <App />
      </Toaster>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(pageContent()).not.toBeNull())
  return { ...main, user }
}

const titleOf = (option: HTMLElement): string =>
  option.getAttribute("aria-label")?.split(",")[0] ?? ""

export const titles = (): string[] =>
  screen.queryAllByRole("option").map(titleOf)

export const book = (name: string): HTMLElement =>
  screen.getByRole("option", { name: new RegExp(`^${name}`) })

export const selected = (): string[] =>
  screen
    // An open menu hides the page from a screen reader.
    .queryAllByRole("option", { selected: true, hidden: true })
    .map(titleOf)
