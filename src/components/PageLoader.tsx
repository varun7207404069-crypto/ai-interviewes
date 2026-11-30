'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import DaylightLoader from '@/components/ui/DaylightLoader';

export default function PageLoader() {
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  const startLoading = useCallback(() => {
    setLoading(true);
    setVisible(true);
    setProgress(0);
    const t1 = setTimeout(() => setProgress(20), 80);
    const t2 = setTimeout(() => setProgress(45), 250);
    const t3 = setTimeout(() => setProgress(72), 600);
    const t4 = setTimeout(() => setProgress(88), 1000);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, []);

  const stopLoading = useCallback(() => {
    setProgress(100);
    const t = setTimeout(() => {
      setVisible(false);
      setTimeout(() => {
        setLoading(false);
        setProgress(0);
      }, 300);
    }, 200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const cleanup = startLoading();
    const done = setTimeout(() => stopLoading(), 300);
    return () => { cleanup(); clearTimeout(done); };
  }, [pathname]);

  if (!loading) return null;

  return (
    <>
      {/* top progress bar */}
      <div
        className="fixed top-0 left-0 z-[9999] h-[4px] bg-primary"
        style={{
          width: `${progress}%`,
          borderRadius: '0 99px 99px 0',
          opacity: visible ? 1 : 0,
          transition: 'width 0.5s cubic-bezier(0.4,0,0.2,1), opacity 0.3s ease',
        }}
      />
      {/* the module's loader while the page starts */}
      {progress < 30 && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center pointer-events-none"
          style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.3s ease' }}
        >
          <DaylightLoader size="lg" />
        </div>
      )}
    </>
  );
}
