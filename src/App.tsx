/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { HostView } from './components/host/HostView';
import { VoteView } from './components/vote/VoteView';

type ExplicitRoute = 'auto' | 'host' | 'votar';

function parseRoute(pathname: string): ExplicitRoute {
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/host') return 'host';
  if (clean === '/votar') return 'votar';
  return 'auto';
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 767px)').matches;
}

export default function App() {
  const [route, setRoute] = useState<ExplicitRoute>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : 'auto'
  );
  const [isMobile, setIsMobile] = useState<boolean>(detectMobileViewport);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);

    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const handleMediaChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mediaQuery.addEventListener('change', handleMediaChange);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

  if (route === 'votar') {
    return <VoteView />;
  }

  if (route === 'host') {
    return <HostView />;
  }

  // Root path '/': strictly isolate PC (Host) vs Mobile (Participant registration & waiting/voting)
  return isMobile ? <VoteView /> : <HostView />;
}
