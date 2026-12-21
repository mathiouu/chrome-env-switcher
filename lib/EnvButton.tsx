import type { MouseEvent } from 'react';
import type { Environment } from './types';

/** Colored env chip shared by popup sections. */
export function EnvButton({ env, active, small, selected, onClick }: {
  env: Environment;
  active?: boolean;
  small?: boolean;
  /** Keyboard selection in the popup search; scrolled into view through data-selected. */
  selected?: boolean;
  onClick: (e: MouseEvent) => void;
}) {
  return (
    <button
      onClick={onClick}
      title={env.url}
      data-selected={selected || undefined}
      style={{ borderColor: env.color, background: active ? env.color + '33' : undefined }}
      className={`flex items-center gap-1.5 rounded-md border font-semibold transition ${small ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} hover:bg-zinc-800 ${selected ? 'ring-2 ring-sky-400' : ''} ${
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
