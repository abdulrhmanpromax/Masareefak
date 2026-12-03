import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface IosSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  containerClassName?: string;
}

/**
 * Native-grade iOS Select wrapper with appearance-none and strictly inset RTL/LTR chevron.
 */
export const IosSelect: React.FC<IosSelectProps> = ({
  containerClassName = '',
  className = '',
  children,
  ...props
}) => {
  return (
    <div className={`relative w-full min-w-0 ${containerClassName}`}>
      <select
        {...props}
        className={`h-11 w-full appearance-none rounded-xl bg-[var(--bg-grouped)] ps-4 pe-10 text-start text-sm font-medium text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] transition-shadow focus:ring-2 focus:ring-[var(--tint-blue)] ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-[var(--label-secondary)] opacity-60"
      />
    </div>
  );
};
