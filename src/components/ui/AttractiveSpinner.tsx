'use client';
import React from 'react';
import DaylightLoader from './DaylightLoader';

interface AttractiveSpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Kept for existing call sites; the loader is now chosen by module */
  variant?: 'dots' | 'ring' | 'pulse' | 'bounce' | 'wave' | 'orbit';
  color?: 'primary' | 'white' | 'accent';
}

/**
 * Older spinner API, now drawn with the Daylight loaders. Large sizes use the
 * full-colour loader for the current module; small ones (inside buttons and
 * rows) use the same shape in a single colour so it reads on any background.
 */
export default function AttractiveSpinner({ size = 'md', color = 'primary' }: AttractiveSpinnerProps) {
  const small = size === 'sm' || size === 'md';
  const mono = small || color === 'white';
  return (
    <span className={`inline-flex ${color === 'white' ? 'text-white' : mono ? 'text-primary' : ''}`}>
      <DaylightLoader size={size} mono={mono} />
    </span>
  );
}
