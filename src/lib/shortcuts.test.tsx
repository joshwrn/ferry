import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { Textarea } from "@/components/ui/textarea"
import { SHORTCUTS, useShortcut } from "./shortcuts"

const Page = ({
  onSearch,
  onEdit,
}: {
  onSearch: () => void
  onEdit: () => void
}): ReactElement => {
  useShortcut("search", onSearch)
  useShortcut("editDetails", onEdit)
  return <input aria-label="Title" />
}

describe("Shortcuts", () => {
  it("has one shortcut for each key", () => {
    const keys = Object.values(SHORTCUTS).map((shortcut) => shortcut.keys)

    expect(new Set(keys).size).toBe(keys.length)
  })

  it("runs on its keys alone", async () => {
    const onSearch = vi.fn()
    render(<Page onSearch={onSearch} onEdit={vi.fn()} />)

    await userEvent.keyboard(
      "f{Control>}f{/Control}{Meta>}{Shift>}f{/Shift}{/Meta}",
    )
    expect(onSearch).not.toHaveBeenCalled()

    await userEvent.keyboard("{Meta>}f{/Meta}")
    expect(onSearch).toHaveBeenCalledOnce()
  })

  it("leaves a field its own keys", async () => {
    const [onSearch, onEdit] = [vi.fn(), vi.fn()]
    render(<Page onSearch={onSearch} onEdit={onEdit} />)

    await userEvent.click(screen.getByLabelText("Title"))
    await userEvent.keyboard("{Meta>}i{/Meta}{Meta>}f{/Meta}")

    expect(onEdit).not.toHaveBeenCalled()
    expect(onSearch).toHaveBeenCalledOnce()
  })

  it("does nothing while a dialog is open", async () => {
    const onSearch = vi.fn()
    render(<Page onSearch={onSearch} onEdit={vi.fn()} />)

    document.body.toggleAttribute("data-scrim-open", true)
    await userEvent.keyboard("{Meta>}f{/Meta}")
    document.body.removeAttribute("data-scrim-open")

    expect(onSearch).not.toHaveBeenCalled()
  })
})

describe("A textarea in a form", () => {
  it("submits on ⌘Enter, and not on any other key", async () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent)}>
        <Textarea aria-label="Description" />
        <button type="submit">Save</button>
      </form>,
    )

    await userEvent.type(screen.getByLabelText("Description"), "a b{Enter}c")
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.keyboard("{Meta>}{Enter}{/Meta}")
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})
