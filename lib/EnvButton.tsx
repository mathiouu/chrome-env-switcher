import type { MouseEvent } from 'react';
import type { Environment } from './types';

/** Colored env chip shared by popup sections. */
export function EnvButton({ env, active, onClick }: {
  env: Environment;
  active?: boolean;
  onClick: (e: MouseEvent) => void;
}) {
  return (
    <button
      onClick={onClick}
      title={env.url}
      style={{ borderColor: env.color, background: active ? env.color + '33' : undefined }}
      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition hover:bg-zinc-800 ${
        active ? 'cursor-default text-white' : 'text-zinc-300'
      }`}
    >
      {active && (
        // "Live" dot: only on the env the current tab is on.
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full opacity-75" style={{ background: env.color }} />
          <span className="relative inline-flex size-2 rounded-full" style={{ background: env.color }} />
        </span>
      )}
      {env.name}
    </button>
  );
}
