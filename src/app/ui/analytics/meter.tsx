import clsx from 'clsx';
import { Tag } from '@/app/ui/primitives/pill';

/** Progress toward a target (ranking-point feasibility). */
export function Meter({ label, value, target, probability, format = (v: number) => v.toFixed(0) }: { label: string; value: number; target: number; probability?: number; format?: (v: number) => string }) {
    const pct = Math.max(0, Math.min(1, value / target));
    const verdict = probability === undefined ? undefined : probability > 0.7 ? 'Likely' : probability > 0.35 ? 'Borderline' : 'Unlikely';
    const tone = verdict === 'Likely' ? 'brand' : verdict === 'Borderline' ? 'warn' : 'danger';
    return (
        <div>
            <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">{label}</span>
                <span className="flex items-center gap-2 tabular-nums text-fg-muted">{format(value)} / {format(target)}{verdict && <Tag tone={tone}>{verdict}{probability !== undefined ? ` · ${Math.round(probability * 100)}%` : ''}</Tag>}</span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-surface-3 overflow-hidden">
                <div className={clsx('h-full rounded-full transition-[width]', pct >= 1 ? 'bg-brand' : pct > 0.6 ? 'bg-warn' : 'bg-info')} style={{ width: `${pct * 100}%` }} />
            </div>
        </div>
    );
}
