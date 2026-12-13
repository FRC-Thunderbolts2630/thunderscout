import type { ExternalKeyMap } from '../types';

/*
 * Where the five Statbotics / TBA columns of the picklist CSV come from.
 * The exact 2026 key names are confirmed by the first live sync: the export
 * page lists any key that is still unmapped, and exports 0 for it meanwhile.
 */
export const external: ExternalKeyMap = {
    epaTotal: { source: 'statbotics', candidates: ['epa_total', 'epa.total_points.mean', 'total_points'] },
    epaAutoFuel: { source: 'statbotics', candidates: ['epa.breakdown.auto_fuel', 'epa.breakdown.auto_fuel_count', 'epa.breakdown.auto_points'] },
    epaTeleopFuel: { source: 'statbotics', candidates: ['epa.breakdown.teleop_fuel', 'epa.breakdown.teleop_fuel_count', 'epa.breakdown.teleop_points'] },
    epaEndgameTower: { source: 'statbotics', candidates: ['epa.breakdown.endgame_tower', 'epa.breakdown.endgame_points', 'epa.breakdown.tower_points'] },
    tbaOpr: { source: 'oprs', candidates: ['opr'] },
    tbaHubAutoFuel: { source: 'coprs', candidates: ['Auto Fuel Count', 'Hub Auto Fuel Count', 'autoFuelCount', 'Auto Fuel'] },
    tbaHubTeleopFuel: { source: 'coprs', candidates: ['Teleop Fuel Count', 'Hub Teleop Fuel Count', 'teleopFuelCount', 'Teleop Fuel'] },
    rank: { source: 'rankings', candidates: ['rank'] },
};
