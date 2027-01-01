import type { ReactElement, ReactNode } from "react"
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** `shadcn add toast` in the `base-nova` style, with two changes.
 *
 * The stack sits at the top centre of the window. The registry puts it at the bottom right. Every
 * sign in the transform is thus the other way round. A toast behind the frontmost one peeks down,
 * and a toast that arrives or leaves travels up and off the top edge.
 *
 * The surface follows the floating-surface recipe in `docs/design.md`: a ring and a shadow, and no
 * drawn border. A toast floats in front of the page in the way a popover does. */

const toast = ToastPrimitive.createToastManager()

const ToastProvider = (props: ToastPrimitive.Provider.Props): ReactElement => (
  <ToastPrimitive.Provider {...props} />
)

const ToastPortal = (props: ToastPrimitive.Portal.Props): ReactElement => (
  <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
)

/** `pointer-events-none`, so the strip over the title bar does not take a click the window wants.
 * Each toast turns them back on for itself. */
const ToastViewport = ({
  className,
  ...props
}: ToastPrimitive.Viewport.Props): ReactElement => (
  <ToastPrimitive.Viewport
    data-slot="toast-viewport"
    className={cn(
      "pointer-events-none fixed inset-x-4 top-14 z-50 mx-auto w-auto max-w-sm outline-none sm:left-1/2 sm:mx-0 sm:w-full sm:-translate-x-1/2",
      className,
    )}
    {...props}
  />
)

const Toast = ({
  className,
  swipeDirection = ["up", "left", "right"],
  ...props
}: ToastPrimitive.Root.Props): ReactElement => (
  <ToastPrimitive.Root
    data-slot="toast"
    swipeDirection={swipeDirection}
    className={cn(
      "group/toast no-drag pointer-events-auto absolute top-0 left-0 z-[calc(1000-var(--toast-index))] w-full origin-top rounded-2xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
      "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)+calc(var(--toast-index)*var(--gap))+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
      "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+(var(--toast-index)*var(--peek))+(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_500ms,height_150ms]",
      // The bridge the pointer crosses to reach the toast behind this one. It sits above the
      // toast here, because the stack hangs downwards from the top edge.
      "after:absolute after:bottom-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
      "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
      "data-limited:opacity-0 data-starting-style:[transform:translateY(-150%)]",
      "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(-150%)]",
      "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
      "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
      "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
      "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
      "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
      "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
      "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
      "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
      // The travel is the whole of this animation, so a reader who asked for less motion gets none.
      "motion-reduce:transition-none",
      className,
    )}
    {...props}
  />
)

const ToastContent = ({
  className,
  ...props
}: ToastPrimitive.Content.Props): ReactElement => (
  <ToastPrimitive.Content
    data-slot="toast-content"
    className={cn(
      "flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] data-behind:opacity-0 data-expanded:opacity-100",
      className,
    )}
    {...props}
  />
)

const ToastTitle = ({
  className,
  ...props
}: ToastPrimitive.Title.Props): ReactElement => (
  <ToastPrimitive.Title
    data-slot="toast-title"
    className={cn("text-sm font-medium wrap-anywhere", className)}
    {...props}
  />
)

const ToastDescription = ({
  className,
  ...props
}: ToastPrimitive.Description.Props): ReactElement => (
  <ToastPrimitive.Description
    data-slot="toast-description"
    className={cn("text-sm wrap-anywhere text-muted-foreground", className)}
    {...props}
  />
)

const ToastAction = ({
  className,
  render = <Button variant="outline" size="sm" />,
  ...props
}: ToastPrimitive.Action.Props): ReactElement => (
  <ToastPrimitive.Action
    data-slot="toast-action"
    render={render}
    className={cn("shrink-0", className)}
    {...props}
  />
)

const ToastClose = ({
  className,
  children,
  render = <Button variant="ghost" size="icon-sm" />,
  ...props
}: ToastPrimitive.Close.Props): ReactElement => (
  <ToastPrimitive.Close
    data-slot="toast-close"
    aria-label="Close toast"
    render={render}
    className={cn(
      "relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground",
      className,
    )}
    {...props}
  >
    {children ?? <XIcon aria-hidden="true" />}
  </ToastPrimitive.Close>
)

const TOAST_ICONS: Record<string, ReactNode> = {
  success: <CircleCheckIcon aria-hidden="true" />,
  info: <InfoIcon aria-hidden="true" />,
  warning: <TriangleAlertIcon aria-hidden="true" />,
  error: <OctagonXIcon aria-hidden="true" className="text-destructive" />,
  loading: <Loader2Icon aria-hidden="true" className="animate-spin" />,
}

const ToastIcon = ({
  type,
}: {
  type: string | undefined
}): ReactElement | null => {
  const icon = type ? TOAST_ICONS[type] : null
  if (!icon) return null

  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icon}
    </span>
  )
}

const ToastItem = ({
  item,
}: {
  item: ToastPrimitive.Root.ToastObject
}): ReactElement => (
  <Toast toast={item}>
    <ToastContent>
      <ToastIcon type={item.type} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <ToastTitle />
        <ToastDescription />
      </div>
      <ToastAction />
      <ToastClose />
    </ToastContent>
  </Toast>
)

const ToastList = (): ReactElement[] => {
  const { toasts } = ToastPrimitive.useToastManager()

  return toasts.map((item) => <ToastItem key={item.id} item={item} />)
}

const Toaster = ({
  children,
  toastManager = toast,
  ...props
}: ToastPrimitive.Provider.Props): ReactElement => (
  <ToastProvider toastManager={toastManager} {...props}>
    {children}
    <ToastPortal>
      <ToastViewport>
        <ToastList />
      </ToastViewport>
    </ToastPortal>
  </ToastProvider>
)

const createToastManager = ToastPrimitive.createToastManager
const useToastManager = ToastPrimitive.useToastManager

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  createToastManager,
  toast,
  useToastManager,
}
