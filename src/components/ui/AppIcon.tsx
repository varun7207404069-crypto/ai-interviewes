'use client';

import React from 'react';
import { Sparkles, HelpCircle } from 'lucide-react';

interface IconProps {
  name?: string;
  size?: number;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  [key: string]: any;
}

export default function Icon({
  name = 'SparklesIcon',
  size = 24,
  className = '',
  onClick,
  disabled = false,
  ...props
}: IconProps) {
  const IconComponent = name && name.toLowerCase().includes('sparkle') ? Sparkles : HelpCircle;

  return (
    <IconComponent
      size={size}
      className={`${disabled ? 'opacity-50 cursor-not-allowed' : onClick ? 'cursor-pointer hover:opacity-80' : ''} ${className}`}
      onClick={disabled ? undefined : onClick}
      {...props}
    />
  );
}
