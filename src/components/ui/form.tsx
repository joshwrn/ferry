import {
  cloneElement,
  createContext,
  use,
  useId,
  type ComponentProps,
  type ReactElement,
} from "react"
import {
  Controller,
  FormProvider,
  useFormContext,
  useFormState,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form"

import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"

/** The `react-hook-form` field primitives, in the idiom of this app.
 *
 * These are the names of the shadcn `form` shape: `Form`, `FormField`, `FormItem`, `FormLabel`,
 * `FormControl` and `FormMessage`. `docs/react.md` writes its example with the same names. The
 * code here is hand-written, because `shadcn add form` targets Radix and each other primitive in
 * this directory is Base UI. `FormControl` therefore clones its one child and puts the id and the
 * `aria-*` on it, which is the work that the Radix `Slot` did. */

const FormFieldContext = createContext<{ name: string } | null>(null)
const FormItemContext = createContext<{ id: string } | null>(null)

export const Form = FormProvider

export const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  props: ControllerProps<TFieldValues, TName>,
): ReactElement => (
  <FormFieldContext value={{ name: props.name }}>
    <Controller {...props} />
  </FormFieldContext>
)

/** The name, the ids and the error of the one field, for the parts below it. It throws outside a
 * `FormField`, because each of those values is incorrect without one. */
const useFormField = () => {
  const field = use(FormFieldContext)
  const item = use(FormItemContext)
  const { getFieldState } = useFormContext()
  // This hook comes before the guard below, because a hook cannot run conditionally.
  // `name: undefined` is a legal subscription to the state of the full form.
  const formState = useFormState({ name: field?.name })

  if (!field || !item)
    throw new Error("useFormField must be used within <FormField>")

  return {
    name: field.name,
    formItemId: `${item.id}-form-item`,
    formDescriptionId: `${item.id}-form-item-description`,
    formMessageId: `${item.id}-form-item-message`,
    ...getFieldState(field.name, formState),
  }
}

export const FormItem = ({
  className,
  ...props
}: ComponentProps<"div">): ReactElement => {
  const id = useId()

  return (
    <FormItemContext value={{ id }}>
      <div
        data-slot="form-item"
        className={cn("flex flex-col gap-1.5", className)}
        {...props}
      />
    </FormItemContext>
  )
}

export const FormLabel = ({
  className,
  ...props
}: ComponentProps<typeof Label>): ReactElement => {
  const { error, formItemId } = useFormField()

  return (
    <Label
      data-slot="form-label"
      data-error={Boolean(error)}
      className={cn(
        "font-normal text-foreground data-[error=true]:text-destructive",
        className,
      )}
      htmlFor={formItemId}
      {...props}
    />
  )
}

/** What a control must accept: the id that the label points at, and the two `aria-*` that carry
 * the error. This is a type and not an assertion. A control that cannot accept these props
 * discards them, and the type makes that a compile error. */
type FieldControlProps = {
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
}

/** Puts the id and the `aria-*` of the field on the control that it holds. One element child
 * only. */
export const FormControl = ({
  children,
}: {
  children: ReactElement<FieldControlProps>
}): ReactElement => {
  const { error, formItemId, formDescriptionId, formMessageId } = useFormField()

  return cloneElement(children, {
    id: formItemId,
    "aria-describedby": error
      ? `${formDescriptionId} ${formMessageId}`
      : formDescriptionId,
    "aria-invalid": Boolean(error),
  })
}

export const FormDescription = ({
  className,
  ...props
}: ComponentProps<"p">): ReactElement => {
  const { formDescriptionId } = useFormField()

  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn("text-xs leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  )
}

/** The error of the field, or nothing. It shows the message of the schema, thus the words stay in
 * the zod schema with the rule, and not in the markup. */
export const FormMessage = ({
  className,
  ...props
}: Omit<ComponentProps<"p">, "children">): ReactElement | null => {
  const { error, formMessageId } = useFormField()
  const message = error ? String(error.message ?? "") : ""

  if (!message) return null

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      className={cn("text-xs text-destructive", className)}
      {...props}
    >
      {message}
    </p>
  )
}
