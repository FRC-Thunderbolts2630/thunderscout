import { z } from 'zod';

export const autoClimbValues = ['none', 'failed', 'l1_side', 'l1_middle'] as const;
export const endClimbValues = ['none', 'failed', 'l1_middle', 'l1_side', 'l2_middle', 'l2_side', 'l3_middle', 'l3_side'] as const;
export const defenseValues = ['none', 'inactive_only', 'both'] as const;
export const freezeValues = ['none', 'recovered', 'not_recovered'] as const;

const count = (max: number) => z.number().int().min(0).max(max);
const rating = z.number().int().min(0).max(5);

export const answersSchema = z.object({
    robotNoShow: z.boolean().default(false),
    autoFuel: count(150).default(0),
    autoClimb: z.enum(autoClimbValues).default('none'),
    teleopFuel: count(400).default(0),
    deliveryFuel: count(300).default(0),
    deliveryActive: z.boolean().default(false),
    deliveryInactive: z.boolean().default(false),
    deliveryOtherSide: z.boolean().default(false),
    endClimb: z.enum(endClimbValues),
    defense: z.enum(defenseValues),
    defenseRating: rating.optional(),
    deliveryRating: rating.optional(),
    robotFreeze: z.enum(freezeValues),
    robotStuck: z.boolean().default(false),
    robotFoul: z.boolean().default(false),
    notes: z.string().max(280).default(''),
});

export type MatchAnswers = z.infer<typeof answersSchema>;

export const defaultAnswers: MatchAnswers = {
    robotNoShow: false,
    autoFuel: 0,
    autoClimb: 'none',
    teleopFuel: 0,
    deliveryFuel: 0,
    deliveryActive: false,
    deliveryInactive: false,
    deliveryOtherSide: false,
    endClimb: 'none',
    defense: 'none',
    robotFreeze: 'none',
    robotStuck: false,
    robotFoul: false,
    notes: '',
};

export const pitSchema = z.object({
    driveTrain: z.enum(['swerve', 'tank', 'mecanum', 'other']).optional(),
    weightKg: z.number().min(0).max(80).optional(),
    shooterType: z.enum(['turret', 'single', 'dumper', 'none']).optional(),
    hopperSize: z.number().int().min(1).max(5).optional(),
    intake: z.enum(['ground', 'outpost', 'both', 'none']).optional(),
    canBump: z.boolean().default(false),
    canTrench: z.boolean().default(false),
    preferredStart: z.enum(['left', 'center', 'right', 'any']).optional(),
    autoRoutines: z.string().max(300).default(''),
    climbLevels: z.array(z.enum(['l1', 'l2', 'l3'])).default([]),
    climbPositions: z.array(z.enum(['side', 'middle'])).default([]),
    autoClimbCapable: z.boolean().default(false),
    defenseRating: rating.optional(),
    deliveryRating: rating.optional(),
    minorIssue: z.boolean().default(false),
    majorIssue: z.boolean().default(false),
    issueNotes: z.string().max(200).default(''),
    photos: z.array(z.string()).max(4).default([]),
    notes: z.string().max(400).default(''),
});

export type PitAnswers = z.infer<typeof pitSchema>;

export const defaultPit: PitAnswers = {
    canBump: false, canTrench: false, autoRoutines: '', climbLevels: [], climbPositions: [],
    autoClimbCapable: false, minorIssue: false, majorIssue: false, issueNotes: '', photos: [], notes: '',
};
