/** Pure numeric helpers (no game knowledge). */

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function variance(xs: number[], sample = true): number {
    if (xs.length < 2) return 0;
    const m = mean(xs);
    return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - (sample ? 1 : 0));
}

export const sd = (xs: number[]) => Math.sqrt(variance(xs));

/** Linear-interpolated percentile of a sorted ascending array, p in [0,1]. */
export function percentile(sorted: number[], p: number): number {
    if (sorted.length === 0) return 0;
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Exponentially weighted mean in play order (weights (1-alpha)^age, normalised): recent matches weigh more, no seed bias. */
export function ema(xs: number[], alpha = 0.35): number {
    if (xs.length === 0) return 0;
    let num = 0, den = 0;
    for (let i = 0; i < xs.length; i++) {
        const w = Math.pow(1 - alpha, xs.length - 1 - i);
        num += w * xs[i]; den += w;
    }
    return num / den;
}

/** Standard normal CDF via erf (Abramowitz–Stegun 7.1.26, |err| < 1.5e-7). */
export function normalCdf(z: number): number {
    if (!Number.isFinite(z)) return z > 0 ? 1 : 0;
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** Solve A x = b by Gaussian elimination with partial pivoting. Returns null when singular. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
        if (Math.abs(M[pivot][col]) < 1e-12) return null;
        [M[col], M[pivot]] = [M[pivot], M[col]];
        for (let r = col + 1; r < n; r++) {
            const f = M[r][col] / M[col][col];
            for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
        let s = M[r][n];
        for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
        x[r] = s / M[r][r];
    }
    return x;
}
