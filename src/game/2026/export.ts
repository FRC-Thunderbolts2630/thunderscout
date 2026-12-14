import type { ExportColumn, ExportContext } from '../types';
import { readExternal } from '../external-lookup';
import { external } from './external';

/*
 * The 27 columns ThunderPick expects, in this exact order. Header names are
 * part of the contract: ThunderPick's summary cards look up "Epa Total Points",
 * "Tba Opr", "Auto Fuel Only", "Teleop Fuel Only", "Robot No Show",
 * "Minor Issue", "Major Issue" and "Robot Stuck" by name.
 */
const stat = (ctx: ExportContext, key: string): number | '' => {
    const m = ctx.agg?.metrics[key];
    if (!m || m.n === 0) return '';
    return round(ctx.mode === 'max' ? m.best : m[ctx.mode]);
};
const rate = stat; // rates are stored as means of 0/1
const round = (v: number) => Math.round(v * 100) / 100;
const pitBool = (ctx: ExportContext, id: string) => (ctx.pit ? (ctx.pit[id] ? 1 : 0) : '');
const pitIs = (ctx: ExportContext, id: string, value: string) => (ctx.pit ? (ctx.pit[id] === value ? 1 : 0) : '');
const pitNum = (ctx: ExportContext, id: string) => (ctx.pit && typeof ctx.pit[id] === 'number' ? (ctx.pit[id] as number) : '');
const ratingOrPit = (ctx: ExportContext, key: string, pitId: string) => {
    const s = stat(ctx, key);
    return s !== '' && s > 0 ? s : pitNum(ctx, pitId);
};
const ext = (ctx: ExportContext, key: keyof typeof external) => {
    const v = readExternal(ctx.ext, external[key]);
    return v === undefined ? '' : round(v);
};

export const exportColumns: readonly ExportColumn[] = [
    { header: 'Team', value: c => c.team },
    { header: 'Rank', value: c => ext(c, 'rank'), externalKey: 'rank' },
    { header: 'Auto Fuel Only', value: c => stat(c, 'autoFuelOnly') },
    { header: 'Did Defense', value: c => rate(c, 'didDefense') },
    { header: 'Defense Rating Value', value: c => ratingOrPit(c, 'defenseRating', 'defenseRating') },
    { header: 'Did Delivery', value: c => rate(c, 'didDelivery') },
    { header: 'Delivery Rating Value', value: c => ratingOrPit(c, 'deliveryRating', 'deliveryRating') },
    { header: 'Endgame Climb Points', value: c => stat(c, 'endgamePoints') },
    { header: 'Is Turret Shooter', value: c => pitIs(c, 'shooterType', 'turret') },
    { header: 'Is Dumper', value: c => pitIs(c, 'shooterType', 'dumper') },
    { header: 'Is Single Shooter', value: c => pitIs(c, 'shooterType', 'single') },
    { header: 'Can Do Bump', value: c => pitBool(c, 'canBump') },
    { header: 'Can Do Trench', value: c => pitBool(c, 'canTrench') },
    { header: 'Hopper Size Score', value: c => pitNum(c, 'hopperSize') },
    { header: 'Robot No Show', value: c => rate(c, 'didNotShowUp') },
    { header: 'Delivery Other Side', value: c => rate(c, 'deliveryOtherSide') },
    { header: 'Minor Issue', value: c => rate(c, 'minorIssue') },
    { header: 'Major Issue', value: c => rate(c, 'majorIssue') },
    { header: 'Robot Stuck', value: c => rate(c, 'didStuckOnFuel') },
    { header: 'Robot Foul', value: c => rate(c, 'didCommitFoul') },
    { header: 'Epa Auto Fuel', value: c => ext(c, 'epaAutoFuel'), externalKey: 'epaAutoFuel' },
    { header: 'Epa Endgame Tower', value: c => ext(c, 'epaEndgameTower'), externalKey: 'epaEndgameTower' },
    { header: 'Epa Teleop Fuel', value: c => ext(c, 'epaTeleopFuel'), externalKey: 'epaTeleopFuel' },
    { header: 'Epa Total Points', value: c => ext(c, 'epaTotal'), externalKey: 'epaTotal' },
    { header: 'Tba Hub Auto Fuel Count', value: c => ext(c, 'tbaHubAutoFuel'), externalKey: 'tbaHubAutoFuel' },
    { header: 'Tba Hub Teleop Fuel Count', value: c => ext(c, 'tbaHubTeleopFuel'), externalKey: 'tbaHubTeleopFuel' },
    { header: 'Tba Opr', value: c => ext(c, 'tbaOpr'), externalKey: 'tbaOpr' },
];

/** Extra columns ThunderPick ingests as plain metrics (`?extended=1`). */
export const extendedColumns: readonly ExportColumn[] = [
    { header: 'Teleop Fuel Only', value: c => stat(c, 'teleopFuelOnly') },
    { header: 'Contributed Points', value: c => stat(c, 'contributedPoints') },
    { header: 'Matches Scouted', value: c => c.agg?.n ?? 0 },
    { header: 'Consistency', value: c => (c.agg ? round(c.agg.consistency) : '') },
    { header: 'Match13 xP', value: c => ext(c, 'xpTotal'), externalKey: 'xpTotal' },
];
