import { describe, expect, it } from 'vitest';
import { exportColumns } from './export';
import type { ExportContext, TeamAggregate } from '../types';

/** Exact header order ThunderPick's 2026 export uses (see e2e/fixtures/season-2026.csv there). */
const THUNDERPICK_HEADERS = [
    'Team', 'Rank', 'Auto Fuel Only', 'Did Defense', 'Defense Rating Value', 'Did Delivery', 'Delivery Rating Value',
    'Endgame Climb Points', 'Is Turret Shooter', 'Is Dumper', 'Is Single Shooter', 'Can Do Bump', 'Can Do Trench',
    'Hopper Size Score', 'Robot No Show', 'Delivery Other Side', 'Minor Issue', 'Major Issue', 'Robot Stuck', 'Robot Foul',
    'Epa Auto Fuel', 'Epa Endgame Tower', 'Epa Teleop Fuel', 'Epa Total Points', 'Tba Hub Auto Fuel Count', 'Tba Hub Teleop Fuel Count', 'Tba Opr',
];

/** ThunderPick's storage key for a header (src/app/lib/types.ts fieldKey). */
const fieldKey = (name: string) => name.toLowerCase().replace(/\s+/g, '');

const stats = (mean: number, n = 3) => ({ n, mean, sd: 0, min: mean, max: mean, top80: mean, recent3: mean, best: mean, series: [] });

const agg: TeamAggregate = {
    team: 2630, n: 3, consistency: 0.9, lastMatchOrdinal: 12,
    metrics: {
        autoFuelOnly: stats(12.5), didDefense: stats(0.33), defenseRating: stats(3.5, 1), didDelivery: stats(0.67), deliveryRating: stats(4, 2),
        endgamePoints: stats(20), didNotShowUp: stats(0), deliveryOtherSide: stats(0.33), minorIssue: stats(0.33), majorIssue: stats(0),
        didStuckOnFuel: stats(0), didCommitFoul: stats(0.33),
    },
};

const ctx: ExportContext = {
    team: 2630, agg, mode: 'mean',
    pit: { shooterType: 'turret', canBump: true, canTrench: false, hopperSize: 4 },
    ext: {
        rankings: { rank: 7 },
        oprs: { opr: 41.2 },
        coprs: { 'Auto Fuel Count': 9.1, 'Teleop Fuel Count': 33.3 },
        statbotics: { epa_total: 55.5, epa: { breakdown: { auto_fuel: 10.1, teleop_fuel: 30.2, endgame_tower: 15.3 } } },
    },
};

describe('2026 picklist export', () => {
    it('emits exactly the 27 ThunderPick headers in order', () => {
        expect(exportColumns.map(c => c.header)).toEqual(THUNDERPICK_HEADERS);
    });

    it('header keys round-trip through ThunderPick fieldKey without collisions', () => {
        const keys = exportColumns.map(c => fieldKey(c.header));
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys).toContain('epatotalpoints');
        expect(keys).toContain('tbaopr');
    });

    it('maps aggregates, pit answers and external stats to the right columns', () => {
        const row = Object.fromEntries(exportColumns.map(c => [c.header, c.value(ctx)]));
        expect(row['Team']).toBe(2630);
        expect(row['Rank']).toBe(7);
        expect(row['Auto Fuel Only']).toBe(12.5);
        expect(row['Did Defense']).toBe(0.33);
        expect(row['Defense Rating Value']).toBe(3.5);
        expect(row['Endgame Climb Points']).toBe(20);
        expect(row['Is Turret Shooter']).toBe(1);
        expect(row['Is Dumper']).toBe(0);
        expect(row['Is Single Shooter']).toBe(0);
        expect(row['Can Do Bump']).toBe(1);
        expect(row['Can Do Trench']).toBe(0);
        expect(row['Hopper Size Score']).toBe(4);
        expect(row['Epa Auto Fuel']).toBe(10.1);
        expect(row['Epa Teleop Fuel']).toBe(30.2);
        expect(row['Epa Endgame Tower']).toBe(15.3);
        expect(row['Epa Total Points']).toBe(55.5);
        expect(row['Tba Hub Auto Fuel Count']).toBe(9.1);
        expect(row['Tba Hub Teleop Fuel Count']).toBe(33.3);
        expect(row['Tba Opr']).toBe(41.2);
    });

    it('leaves cells blank when there is no data instead of inventing zeros', () => {
        const row = Object.fromEntries(exportColumns.map(c => [c.header, c.value({ team: 1, agg: undefined, pit: undefined, ext: {}, mode: 'mean' })]));
        expect(row['Auto Fuel Only']).toBe('');
        expect(row['Is Turret Shooter']).toBe('');
        expect(row['Epa Total Points']).toBe('');
    });

    it('falls back to the pit rating when no match report rated defense', () => {
        const row = Object.fromEntries(exportColumns.map(c => [c.header, c.value({ ...ctx, agg: { ...agg, metrics: { ...agg.metrics, defenseRating: stats(0, 0) } }, pit: { defenseRating: 2 } })]));
        expect(row['Defense Rating Value']).toBe(2);
    });
});
