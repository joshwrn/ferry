import "./index.css"

import { StrictMode } from "react"
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { MotionConfig } from "motion/react"
import { createRoot } from "react-dom/client"

import { App } from "@/app"
import { reasonOf } from "@/lib/reason"
import { applyStoredTheme } from "@/lib/stored-theme"
import { toast, Toaster } from "@/components/ui/toast"
import { TooltipProvider } from "@/components/ui/tooltip"

const root = document.getElementById("root")
if (!root) throw new Error("index.html has no #root")

applyStoredTheme()

/** An answer of main stays good until something changes it. The page writes its own changes in the cache,
 * and main says when the Shelf has changed (`lib/shelf.ts`). */
const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error) => toast.add({ type: "error", title: reasonOf(error) }),
  }),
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
