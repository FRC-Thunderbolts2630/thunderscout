// 2026 REBUILT scoring constants (confirmed with the team; the Scoutradioz form's 10 for the auto L1 climb was wrong).
export const FUEL_POINTS = 1;
export const AUTO_CLIMB_L1_POINTS = 15;
export const ENDGAME_CLIMB_POINTS = { none: 0, failed: 0, l1: 10, l2: 20, l3: 30 } as const;
export const RP = { energizedFuel: 100, superchargedFuel: 360, traversalTowerPoints: 50 } as const;
export const AUTO_SECONDS = 20;
export const TELEOP_SECONDS = 140;
