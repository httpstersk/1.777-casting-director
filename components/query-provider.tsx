"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { useState } from "react"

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

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
