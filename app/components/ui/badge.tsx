import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'outline' | 'secondary' }) {
  const variantClasses: Record<string, string> = {
    default: 'bg-primary text-primary-foreground',
    outline: 'border border-input text-foreground',
    secondary: 'bg-secondary text-secondary-foreground',
  };
  return (
    <div
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', variantClasses[variant], className)}
      {...props}
    />
  );
}
