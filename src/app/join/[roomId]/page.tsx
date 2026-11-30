import { Suspense } from 'react';
import JoinRoomClient from './JoinRoomClient';

export default function JoinRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-stage flex items-center justify-center text-ink-3 text-sm">
          Loading room…
        </div>
      }
    >
      <JoinRoomClient />
    </Suspense>
  );
}
