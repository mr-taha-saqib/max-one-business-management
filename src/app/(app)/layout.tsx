import { Suspense, type ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { Skeleton } from '@/components/ui/basics';

export default function AppLayout({ children }: { children: ReactNode }) {
  return <Shell><Suspense fallback={<Skeleton />}>{children}</Suspense></Shell>;
}
