import React from 'react';
import type { Metadata, Viewport } from 'next';
import '../styles/tailwind.css';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { AchievementProvider } from '@/components/ui/AchievementToast';
import { WalkthroughProvider } from '@/contexts/WalkthroughContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import NavigationLoadingBar from '@/components/ui/NavigationLoadingBar';
import NavigationFeedback from '@/components/ui/NavigationFeedback';
import PageLoader from '@/components/PageLoader';
import { Suspense } from 'react';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import TicketAlertProvider from '@/components/TicketAlertProvider';
import ServiceWorkerRegistrar from '@/components/ServiceWorkerRegistrar';


export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'AI Smart Interviewer — Automated Technical Interview Platform',
  description:
    'AI Smart Interviewer conducts, scores, and reports on voice-based technical interviews — helping recruiting teams evaluate candidates faster and more consistently.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/dm-sans-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/bricolage-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* Apply the saved theme before first paint so dark mode never flashes light */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('app-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Suspense fallback={null}>
          <GoogleAnalytics />
        </Suspense>
        <ThemeProvider>
          <AuthProvider>
            <NavigationProvider>
              <AchievementProvider>
                <WalkthroughProvider>
                  <TicketAlertProvider>
                    <NavigationLoadingBar />
                    <NavigationFeedback />
                    <PageLoader />
                    {children}
                  </TicketAlertProvider>
                </WalkthroughProvider>
              </AchievementProvider>
            </NavigationProvider>
          </AuthProvider>
        </ThemeProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{
            duration: 3000,
            style: {
              fontFamily: 'var(--font-sans)',
              fontSize: '14px',
              borderRadius: '14px',
            },
          }}
        />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
