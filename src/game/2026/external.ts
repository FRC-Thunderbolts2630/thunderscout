import type { ExternalKeyMap } from '../types';

/*
 * Where the Statbotics / TBA / match13 columns of the picklist CSV come from.
 * The exact 2026 key names are confirmed by the first live sync: the export
 * page lists any key that is still unmapped, and exports 0 for it meanwhile.
 */
export const external: ExternalKeyMap = {
    epaTotal: { source: 'statbotics', candidates: ['epa_total', 'epa.total_points.mean', 'total_points'] },
    epaAutoFuel: { source: 'statbotics', candidates: ['epa.breakdown.auto_fuel', 'epa.breakdown.auto_fuel_count', 'epa.breakdown.auto_points'] },
    epaTeleopFuel: { source: 'statbotics', candidates: ['epa.breakdown.teleop_fuel', 'epa.breakdown.teleop_fuel_count', 'epa.breakdown.teleop_points'] },
    epaEndgameTower: { source: 'statbotics', candidates: ['epa.breakdown.endgame_tower', 'epa.breakdown.endgame_points', 'epa.breakdown.tower_points'] },
    tbaOpr: { source: 'oprs', candidates: ['opr'] },
    tbaHubAutoFuel: { source: 'coprs', candidates: ['Hub Auto Fuel Count', 'Auto Fuel Count', 'autoFuelCount'] }, // confirmed against TBA 2026isios cOPRs
    tbaHubTeleopFuel: { source: 'coprs', candidates: ['Hub Teleop Fuel Count', 'Teleop Fuel Count', 'teleopFuelCount'] }, // confirmed against TBA 2026isios cOPRs
    rank: { source: 'rankings', candidates: ['rank'] },
    // match13 xP: event rating after the latest match (xpEnd), then the season rating before the event starts.
    xpTotal: { source: 'match13', candidates: ['xp', 'xpEnd', 'season_xp'] }, // confirmed against match13 2026isios
    xpAuto: { source: 'match13', candidates: ['xp_auto', 'xAuto', 'season_xp_auto'] },
    xpTeleop: { source: 'match13', candidates: ['xp_teleop', 'xTele', 'season_xp_teleop'] },
    xpEndgame: { source: 'match13', candidates: ['xp_endgame', 'xEnd', 'season_xp_endgame'] },
    // Spreads for the EPA + xP match prediction.
    xpVar: { source: 'match13', candidates: ['xVar'] },
    epaSd: { source: 'statbotics', candidates: ['epa_sd', 'epa.total_points.sd'] },
};
