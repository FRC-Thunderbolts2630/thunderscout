import type { GameConfig } from './types';
import { game2026 } from './2026';

/** Every season this build knows. Add a folder under src/game and register it here. */
export const GAMES: Record<number, GameConfig<any, any>> = {
    2026: game2026,
};

export const LATEST_YEAR = Math.max(...Object.keys(GAMES).map(Number));

export function gameForYear(year: number): GameConfig<any, any> {
    const g = GAMES[year];
    if (!g) throw new Error(`No game configuration for ${year}. Add src/game/${year} and register it in src/game/index.ts.`);
    return g;
}

export const hasGame = (year: number) => year in GAMES;
export { type GameConfig } from './types';
