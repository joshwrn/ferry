import "./index.css"

import { StrictMode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MotionConfig } from "motion/react"
import { createRoot } from "react-dom/client"

import { App } from "@/app"
import { applyStoredTheme } from "@/lib/stored-theme"
import { Toaster } from "@/components/ui/toast"
import { TooltipProvider } from "@/components/ui/tooltip"

const root = document.getElementById("root")
if (!root) throw new Error("index.html has no #root")

applyStoredTheme()

/** Main says when something it answered has changed, so an answer never becomes stale on its own. */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Infinity, retry: false, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
})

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
