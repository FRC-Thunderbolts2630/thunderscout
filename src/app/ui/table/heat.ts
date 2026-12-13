/** Copied from ThunderPick columns.ts so both apps colour tables the same way. */
const LOWER_IS_BETTER = /issue|stuck|no.?show|foul|penalt|fail|broke|disabled|dead|tipped|card|error|froze|freeze/i;
export const lowerIsBetterByName = (name: string) => LOWER_IS_BETTER.test(name);

/**
 * Heatmap tint with one meaning per direction, so the table stays calm:
 *  - higher is better: green that strengthens toward the top values
 *  - lower is better (issues, fouls…): red only where there is a real problem
 * `t` is the value's position between the column min (0) and max (1).
 */
export function heatColor(t: number, muted: boolean, lowerBetter = false): string | undefined {
    const x = Math.max(0, Math.min(1, t));
    if (lowerBetter) {
        if (x < 0.15) return undefined;
        const k = (x - 0.15) / 0.85;
        return muted ? `hsl(0 0% 60% / ${(0.05 + k * 0.08).toFixed(3)})` : `hsl(2 80% 55% / ${(0.10 + k * 0.32).toFixed(3)})`;
    }
    if (x < 0.3) return undefined;
    const k = (x - 0.3) / 0.7;
    const hue = 95 + k * 50; // yellow-green -> green
    return muted ? `hsl(0 0% 60% / ${(0.04 + k * 0.08).toFixed(3)})` : `hsl(${hue.toFixed(0)} 70% 45% / ${(0.08 + k * 0.40).toFixed(3)})`;
}
