'use client';
import React from 'react';
import { useNavigation } from '@/contexts/NavigationContext';
import DaylightLoader from './DaylightLoader';

export default function PageLoadingOverlay() {
  const { isNavigating } = useNavigation();

  if (!isNavigating) return null;

  return (
    <div className="fixed inset-0 bg-background/85 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="bg-card rounded-[28px] px-10 py-9 shadow-[0_26px_50px_rgb(18_19_26/0.14)] max-w-sm mx-4">
        <div className="flex flex-col items-center gap-5">
          <DaylightLoader size="xl" />
          <div className="text-center space-y-1">
            <p className="font-display text-lg font-800 text-foreground">Loading</p>
            <p className="text-sm text-muted-foreground">Getting your page ready.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
