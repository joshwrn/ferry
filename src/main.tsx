import "./index.css"

import { StrictMode } from "react"
import { QueryClientProvider } from "@tanstack/react-query"
import { MotionConfig } from "motion/react"
import { createRoot } from "react-dom/client"

import { App } from "@/app"
import { createQueryClient } from "@/lib/query-client"
import { applyStoredTheme } from "@/lib/stored-theme"
import { Toaster } from "@/components/ui/toast"
import { TooltipProvider } from "@/components/ui/tooltip"

const root = document.getElementById("root")
if (!root) throw new Error("index.html has no #root")

applyStoredTheme()

const queryClient = createQueryClient()

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delay={400}>
          <Toaster>
            <App />
          </Toaster>
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
