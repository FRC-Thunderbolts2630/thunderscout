/** Tiny inline trend line (SVG). */
export function Sparkline({ values, width = 88, height = 26, lowerIsBetter }: { values: number[]; width?: number; height?: number; lowerIsBetter?: boolean }) {
    if (values.length < 2) return null;
    const min = Math.min(...values), max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 4) + 2, height - 3 - ((v - min) / span) * (height - 6)] as const);
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const up = values[values.length - 1] >= values[0];
    const good = lowerIsBetter ? !up : up;
    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0" aria-hidden="true">
            <path d={d} fill="none" stroke={good ? 'rgb(var(--c-brand))' : 'rgb(var(--c-warn))'} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
            <circle cx={last[0]} cy={last[1]} r="2" fill={good ? 'rgb(var(--c-brand))' : 'rgb(var(--c-warn))'} />
        </svg>
    );
}
