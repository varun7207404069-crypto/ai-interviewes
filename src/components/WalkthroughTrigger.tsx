'use client';
import React, { useEffect } from 'react';
import { useWalkthrough } from '@/contexts/WalkthroughContext';
import { candidateWalkthrough, recruiterWalkthrough, adminWalkthrough } from '@/lib/walkthroughSteps';
import { Play, RotateCcw } from 'lucide-react';

interface WalkthroughTriggerProps {
  role: 'candidate' | 'recruiter' | 'admin';
  autoStart?: boolean;
  variant?: 'default' | 'stage';
}

const CONFIGS = {
  candidate: candidateWalkthrough,
  recruiter: recruiterWalkthrough,
  admin: adminWalkthrough,
};

const ROLE_COLORS = {
  candidate: 'bg-primary-soft border-primary/25 text-primary-deep hover:bg-primary-soft',
  recruiter: 'bg-primary-soft border-primary/25 text-primary-deep hover:bg-primary-soft',
  admin: 'bg-primary-soft border-primary/20 text-primary-deep hover:bg-primary-soft',
};

export default function WalkthroughTrigger({ role, autoStart = false, variant = 'default' }: WalkthroughTriggerProps) {
  const { startWalkthrough, hasCompletedWalkthrough, isActive } = useWalkthrough();
  const config = CONFIGS[role];
  const completed = hasCompletedWalkthrough(config.id);

  useEffect(() => {
    if (autoStart && !completed && !isActive) {
      const timer = setTimeout(() => startWalkthrough(config), 1200);
      return () => clearTimeout(timer);
    }
  }, [autoStart, completed, isActive]);

  const handleStart = () => startWalkthrough(config);

  if (variant === 'stage') {
    return (
      <button onClick={handleStart} className="btn btn-lg text-stage-muted hover:text-white hover:bg-white/10">
        {completed ? <RotateCcw size={15} /> : <Play size={15} />}
        {completed ? 'Replay the tour' : 'Take the tour'}
      </button>
    );
  }

  return (
    <button
      onClick={handleStart}
      title={completed ? 'Restart tour' : 'Start guided tour'}
      className="btn btn-quiet"
    >
      {completed ? <RotateCcw size={14} /> : <Play size={14} />}
      {completed ? 'Replay tour' : 'Take the tour'}
    </button>
  );
}
