'use client';

import { AuthProvider } from '@/components/auth/auth-context';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { PaletteApplier } from '@/components/theme/palette-applier';
import { Toaster } from '@/components/ui/toaster';
import { apolloClient } from '@/lib/apollo-client';
import { ApolloProvider } from '@apollo/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';

// Create a client for React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute
      refetchOnWindowFocus: false,
    },
  },
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <ApolloProvider client={apolloClient}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <PaletteApplier />
            {children}
          </AuthProvider>
          <Toaster />
        </QueryClientProvider>
      </ApolloProvider>
    </ErrorBoundary>
  );
}