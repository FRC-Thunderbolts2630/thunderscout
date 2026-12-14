'use client';

import clsx from 'clsx';
import { CheckIcon } from '@heroicons/react/24/outline';

export type StepperStage = { key: string; label: string; disabled?: boolean };

export function StageStepper({ stages, current, visited, onJump, timer }: { stages: StepperStage[]; current: string; visited: Set<string>; onJump: (key: string) => void; timer?: React.ReactNode }) {
    return (
        <nav aria-label="Stages" className="flex items-center gap-1 px-2 sm:px-4 h-11 overflow-x-auto no-scrollbar border-b border-line/[0.07] bg-bg/85 backdrop-blur-md">
            {stages.map((s, i) => {
                const done = visited.has(s.key) && s.key !== current;
                const active = s.key === current;
                return (
                    <button key={s.key} type="button" disabled={s.disabled} aria-current={active ? 'step' : undefined} onClick={() => onJump(s.key)}
                        className={clsx('focus-ring inline-flex items-center gap-1 sm:gap-1.5 h-10 sm:h-8 px-1.5 sm:px-2.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:line-through disabled:opacity-40 disabled:cursor-not-allowed',
                            active ? 'bg-brand/10 text-brand' : done ? 'text-brand/80 hover:bg-surface-3' : 'text-fg-muted hover:bg-surface-3')}>
                        <span className={clsx('flex w-4 h-4 items-center justify-center rounded-full text-[10px] tabular-nums', active ? 'bg-brand text-on-brand' : done ? 'bg-brand/20 text-brand' : 'bg-surface-3 text-fg-subtle')}>
                            {done ? <CheckIcon className="w-3 h-3" strokeWidth={3} /> : i + 1}
                        </span>
                        {s.label}
                    </button>
                );
            })}
            {timer && <span className="ml-auto pl-2">{timer}</span>}
        </nav>
    );
}
