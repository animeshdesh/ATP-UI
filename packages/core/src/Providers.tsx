import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FeedbackProvider, MotionProvider, ToastProvider } from '@atp/ui';
import { BrandProvider, type Brand } from './brand';
import { SessionProvider, useSession } from './session';

export const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    },
  });

export function Providers({
  client,
  brand,
  children,
}: {
  client: QueryClient;
  brand: Brand;
  children: ReactNode;
}) {
  return (
    <QueryClientProvider client={client}>
      <BrandProvider brand={brand}>
        <MotionProvider>
          <ToastProvider>
            <SessionProvider>
              <SessionFeedback>{children}</SessionFeedback>
            </SessionProvider>
          </ToastProvider>
        </MotionProvider>
      </BrandProvider>
    </QueryClientProvider>
  );
}

/** Sounds, haptics and celebrations follow the signed-in person on this phone (D-059). */
function SessionFeedback({ children }: { children: ReactNode }) {
  const { session } = useSession();
  return <FeedbackProvider userKey={session?.user.key ?? null}>{children}</FeedbackProvider>;
}
