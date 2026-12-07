import * as React from 'react';
import { cn } from '@/lib/utils';

const Input = React.forwardRef(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      'flex h-10 w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-xs transition-colors outline-none placeholder:text-ink-muted/70 focus-visible:border-sky focus-visible:ring-2 focus-visible:ring-sky/25 disabled:cursor-not-allowed disabled:opacity-60',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export { Input };
