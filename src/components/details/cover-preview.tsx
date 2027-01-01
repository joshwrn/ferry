import type { ReactElement } from "react"

import { usePreview } from "@/lib/found-covers"
import { Skeleton } from "@/components/ui/skeleton"

/** A small cover from a website. It fills what it is in, and is a skeleton until it is downloaded. */
export const CoverPreview = ({
  address,
  onBroken,
}: {
  address: string
  /** The picture cannot be shown. */
  onBroken?: () => void
}): ReactElement => {
  const { data, isError } = usePreview(address)
  if (!data && !isError)
    return <Skeleton className="size-full rounded-none bg-foreground/10" />
  return (
    <img
      // What could not be downloaded fails here, like what is no picture.
      src={data ?? "data:,"}
      alt=""
      className="size-full animate-in object-cover duration-200 fade-in"
      onError={onBroken}
    />
  )
}
