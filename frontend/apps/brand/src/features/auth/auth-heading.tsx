import type { ReactNode } from 'react';

export function AuthHeading({ title, subtitle }: { title: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-h1 text-on-surface">{title}</h1>
      {subtitle ? <p className="mt-2 text-body text-on-surface-variant">{subtitle}</p> : null}
    </div>
  );
}
