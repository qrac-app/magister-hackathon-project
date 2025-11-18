import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConvexQueryClient } from '@convex-dev/react-query'

const CONVEX_URL = import.meta.env.VITE_CONVEX_URL ?? ''
export const convexQueryClient = new ConvexQueryClient(CONVEX_URL)

// Create QueryClient singleton
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryKeyHashFn: convexQueryClient.hashFn(),
      queryFn: convexQueryClient.queryFn(),
      staleTime: Infinity, // Convex queries handle their own staleness
    },
  },
})

// Connect the ConvexQueryClient to the QueryClient once
convexQueryClient.connect(queryClient)

export function getContext() {
  return {
    queryClient,
    convexQueryClient,
  }
}

export function Provider({
  children,
  queryClient,
}: {
  children: React.ReactNode
  queryClient: QueryClient
}) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
