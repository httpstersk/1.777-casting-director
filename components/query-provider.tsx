"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { useState } from "react"

import { useMountEffect } from "@/hooks/use-mount-effect"
import { castingQueryKeys } from "@/lib/api"
import { onThreadJobSettled } from "@/lib/runs/live-runs"

/** Providers take a moment to record a charge, so refetch a little after a job ends. */
const BALANCE_REFRESH_DELAY_MS = 2_000

/** Props for {@link QueryProvider}. */
export interface QueryProviderProps {
  /** Application subtree that requires TanStack Query context. */
  children: ReactNode
}

/**
 * Client-side TanStack Query provider initialized with studio-appropriate defaults
 * (`staleTime: Infinity` and disabled window-focus refetching so expensive fal.ai
 * media generations are never inadvertently re-triggered).
 */
export function QueryProvider({ children }: QueryProviderProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          mutations: {
            retry: false,
          },
          queries: {
            gcTime: Infinity,
            refetchOnReconnect: false,
            refetchOnWindowFocus: false,
            retry: false,
            staleTime: Infinity,
          },
        },
      })
  )

  useMountEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    const stop = onThreadJobSettled(() => {
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => {
        void queryClient.invalidateQueries({
          queryKey: castingQueryKeys.providerBalances,
        })
      }, BALANCE_REFRESH_DELAY_MS)
    })
    return () => {
      stop()
      clearTimeout(refreshTimer)
    }
  })

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
