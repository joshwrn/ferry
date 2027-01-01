import { useEffect } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query"
import type { Theme } from "@shared/domain"

import {
  applyTheme,
  applyTransparency,
  storeTheme,
  storeTransparency,
} from "@/lib/stored-theme"

const themeKey = ["theme"]
const transparencyKey = ["transparency"]

export const useTheme = (): UseQueryResult<Theme> =>
  useQuery({ queryKey: themeKey, queryFn: () => window.api.getTheme() })

export const useSetTheme = (): UseMutationResult<void, Error, Theme> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (theme) => {
      await window.api.setTheme(theme)
      queryClient.setQueryData(themeKey, theme)
    },
  })
}

export const useTransparency = (): UseQueryResult<boolean> =>
  useQuery({
    queryKey: transparencyKey,
    queryFn: () => window.api.getTransparency(),
  })

export const useSetTransparency = (): UseMutationResult<
  void,
  Error,
  boolean
> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (isTransparent) => {
      await window.api.setTransparency(isTransparent)
      queryClient.setQueryData(transparencyKey, isTransparent)
    },
  })
}

/** Keeps the document in the chosen appearance, and keeps the copies for the next launch. The app
 * mounts this once. */
export const useAppliedTheme = (): void => {
  const theme = useTheme().data
  const isTransparent = useTransparency().data

  useEffect(() => {
    if (!theme) return
    storeTheme(theme)
    applyTheme(theme)
    if (theme !== "system") return

    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const followSystem = (): void => applyTheme("system")
    media.addEventListener("change", followSystem)
    return () => media.removeEventListener("change", followSystem)
  }, [theme])

  useEffect(() => {
    if (isTransparent === undefined) return
    storeTransparency(isTransparent)
    applyTransparency(isTransparent)
  }, [isTransparent])
}
