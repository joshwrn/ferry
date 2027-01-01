import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
} from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import { useLiveRef } from "@/lib/use-live-ref"
import { cn } from "@/lib/utils"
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

  const measure = useLiveRef((): void => {
    const field = element.current
    if (!field) return
    // `scrollHeight` includes what `maxHeight` hides, so a cut text is measured whole.
    const isNowLong = field.scrollHeight > MAX_UNCUT_HEIGHT
    setIsLong(isNowLong)
    // The button goes, and would take the keyboard along.
    if (!isNowLong && document.activeElement === toggle.current)
      field.form?.focus()
  })
  useLayoutEffect(() => measure.current(), [props.value, measure])
  useEffect(() => {
    // The user can make the panel wider, and the text then wraps anew.
    const observer = new ResizeObserver(() => measure.current())
    if (element.current) observer.observe(element.current)
    return () => observer.disconnect()
  }, [measure])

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
          // The text is in line with the label, and the box opens around it.
          "-mx-[11px] min-h-0 w-[calc(100%+22px)] resize-none border-transparent dark:bg-transparent dark:focus:bg-input/45",
          !props.readOnly && "not-focus:hover:bg-foreground/5",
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
      <FormItem className="gap-0.5">
        <FormLabel className="text-xs text-muted-foreground">
          Description
        </FormLabel>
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
