import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
} from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import { cn } from "@/lib/utils"
import { QUIET_FIELD, QUIET_HOVER } from "@/components/details/quiet-field"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"

/** Six lines, in pixels. */
const CUT_HEIGHT = 136
/** A button that shows two more lines is not worth its place. */
const MAX_UNCUT_HEIGHT = CUT_HEIGHT + 40

/** Text until the user clicks in it, and then a field. It is one element, so the click puts the caret where
 * it lands. */
const QuietTextarea = ({
  ref,
  className,
  ...props
}: ComponentProps<typeof Textarea>): ReactElement => {
  const element = useRef<HTMLTextAreaElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [isLong, setIsLong] = useState(false)
  // Leaving the field does not shorten it. What is below would move away under the click that left it.
  const [isWhole, setIsWhole] = useState(false)
  const isCut = isLong && !isWhole

  useLayoutEffect(() => {
    const field = element.current
    if (!field) return
    const measure = (): void => {
      // `scrollHeight` includes what `maxHeight` hides, so a cut text is measured whole.
      const isNowLong = field.scrollHeight > MAX_UNCUT_HEIGHT
      setIsLong(isNowLong)
      // The button goes, and would take the keyboard along.
      if (!isNowLong && document.activeElement === toggle.current)
        field.form?.focus()
    }
    measure()
    // The user can make the panel wider, and the text then wraps anew.
    const observer = new ResizeObserver(measure)
    observer.observe(field)
    return () => observer.disconnect()
  }, [props.value])

  const showLess = (): void => {
    element.current?.labels[0]?.scrollIntoView({ block: "nearest" })
    setIsWhole(false)
  }

  return (
    <>
      <Textarea
        {...props}
        ref={(node) => {
          element.current = node
          if (typeof ref === "function") ref(node)
        }}
        onFocus={() => setIsWhole(true)}
        style={{ maxHeight: isCut ? CUT_HEIGHT : undefined }}
        className={cn(
          QUIET_FIELD,
          "min-h-0 resize-none",
          !props.readOnly && QUIET_HOVER,
          // A field that scrolls would take the wheel from the panel.
          "overflow-hidden",
          isCut &&
            "[mask-image:linear-gradient(to_top,transparent,black_3rem)]",
          className,
        )}
      />
      {isLong && (
        <button
          ref={toggle}
          type="button"
          aria-expanded={isWhole}
          className="self-start rounded-md text-xs font-medium hover:underline"
          onClick={isWhole ? showLess : () => setIsWhole(true)}
        >
          {isWhole ? "Show less" : "Read more"}
        </button>
      )}
    </>
  )
}

export const DescriptionField = ({
  control,
  isReadOnly,
}: {
  control: Control<DetailsValues>
  isReadOnly: boolean
}): ReactElement => (
  <FormField
    control={control}
    name="description"
    render={({ field }) => (
      <FormItem className="-mt-2 gap-0.5">
        <FormLabel className="sr-only">Description</FormLabel>
        <FormControl>
          <QuietTextarea
            {...field}
            dir="auto"
            placeholder={isReadOnly ? "No description" : "Add a description"}
            readOnly={isReadOnly}
          />
        </FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
)
