import "react"

declare module "react" {
  interface CSSProperties {
    /** How long an element with `animate-materialize` waits before it arrives. */
    "--stagger"?: string
    "--panel-width"?: string
  }
}
