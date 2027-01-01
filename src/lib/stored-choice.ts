import { useState } from "react"

/** One of a few values, which this window remembers the next time. */
export const useStoredChoice = <TChoice extends string>(
  key: string,
  choices: readonly TChoice[],
  initial: TChoice,
): [TChoice, (choice: TChoice) => void] => {
  const [choice, setChoice] = useState(() => {
    const stored = localStorage.getItem(key)
    return choices.find((other) => other === stored) ?? initial
  })
  return [
    choice,
    (next) => {
      localStorage.setItem(key, next)
      setChoice(next)
    },
  ]
}
