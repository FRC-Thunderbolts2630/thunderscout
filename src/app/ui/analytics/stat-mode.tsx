'use client';

import { InformationCircleIcon } from '@heroicons/react/24/outline';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { MenuButton } from '@/app/ui/primitives/menu';
import { useIsPhone, usePersistentState } from '@/app/ui/primitives/use-media';
import { STAT_MODES, parseStatMode, type StatMode } from '@/app/lib/analytics/aggregate';

const KEY = 'thunderscout_stat_mode';

/** The statistic chosen on Teams, team pages, Compare, the strategy home and Export (remembered on this device). */
export function useStatMode(): [StatMode, (m: StatMode) => void] {
    const [raw, setRaw] = usePersistentState<string>(KEY, 'mean');
    return [parseStatMode(raw), m => setRaw(m)];
}

/** Average · Top 80% · Recent 3 · Max, with a tooltip per option and an info popover that also works on touch. */
export function StatModeControl({ value, onChange, className }: { value: StatMode; onChange: (m: StatMode) => void; className?: string }) {
    const phone = useIsPhone();
    return (
        <div className={`inline-flex items-center gap-0.5 ${className ?? ''}`} data-testid="stat-mode">
            <SegmentedControl label="Statistic" value={value} onChange={onChange} size={phone ? 'sm' : 'md'}
                options={STAT_MODES.map(m => ({ value: m.value, label: phone ? m.short : m.label, title: m.hint }))} />
            <MenuButton align="end" width={300} label="How each statistic is calculated" title="How each statistic is calculated"
                renderTrigger={p => (
                    <button type="button" {...p} aria-label="How each statistic is calculated"
                        className="focus-ring inline-flex items-center justify-center w-11 h-11 rounded-lg text-fg-subtle hover:text-fg hover:bg-surface-3 cursor-pointer">
                        <InformationCircleIcon className="w-5 h-5" aria-hidden="true" />
                    </button>
                )}>
                <dl className="px-3 pb-2 space-y-2 text-sm" data-testid="stat-mode-help">
                    {STAT_MODES.map(m => (
                        <div key={m.value}>
                            <dt className="font-semibold text-fg">{m.label}</dt>
                            <dd className="text-xs text-fg-muted">{m.hint}</dd>
                        </div>
                    ))}
                    <p className="pt-1 text-[11px] text-fg-subtle">Teams with no matches for a stat show –.</p>
                </dl>
            </MenuButton>
        </div>
    );
}
