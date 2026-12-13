import type { FormDefinition } from '../types';
import { FORM_VERSION } from './match-form';

export const pitForm: FormDefinition = {
    version: FORM_VERSION,
    sections: [
        {
            id: 'robot', title: 'Robot',
            elements: [
                {
                    type: 'segmented', id: 'driveTrain', label: 'Drivetrain',
                    options: [
                        { value: 'swerve', label: 'Swerve' }, { value: 'tank', label: 'Tank' },
                        { value: 'mecanum', label: 'Mecanum' }, { value: 'other', label: 'Other' },
                    ],
                },
                { type: 'number', id: 'weightKg', label: 'Weight', unit: 'kg', min: 0, max: 80, step: 1 },
            ],
        },
        {
            id: 'shooter', title: 'Shooter and intake',
            elements: [
                {
                    type: 'segmented', id: 'shooterType', label: 'Shooter type', required: true,
                    options: [
                        { value: 'turret', label: 'Turret shooter' }, { value: 'single', label: 'Single shooter' },
                        { value: 'dumper', label: 'Dumper' }, { value: 'none', label: 'No shooter' },
                    ],
                },
                { type: 'rating', id: 'hopperSize', label: 'Hopper size', min: 1, max: 5, labels: ['Tiny', 'Small', 'Medium', 'Large', 'Huge'] },
                {
                    type: 'segmented', id: 'intake', label: 'Intake',
                    options: [
                        { value: 'ground', label: 'Ground' }, { value: 'outpost', label: 'Outpost' },
                        { value: 'both', label: 'Both' }, { value: 'none', label: 'None' },
                    ],
                },
            ],
        },
        {
            id: 'field', title: 'Field traversal',
            elements: [
                { type: 'checkbox', id: 'canBump', label: 'Can cross the bump' },
                { type: 'checkbox', id: 'canTrench', label: 'Can go through the trench' },
            ],
        },
        {
            id: 'auto', title: 'Autonomous',
            elements: [
                {
                    type: 'segmented', id: 'preferredStart', label: 'Preferred start',
                    options: [
                        { value: 'left', label: 'Left' }, { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' }, { value: 'any', label: 'Any' },
                    ],
                },
                { type: 'text', id: 'autoRoutines', label: 'Auto routines', maxLength: 300, rows: 2, hint: 'What they do in auto and how reliably.' },
            ],
        },
        {
            id: 'climb', title: 'Climb capability',
            elements: [
                {
                    type: 'multi', id: 'climbLevels', label: 'Levels they can reach', columns: 3,
                    options: [{ value: 'l1', label: 'L1' }, { value: 'l2', label: 'L2' }, { value: 'l3', label: 'L3' }],
                },
                {
                    type: 'multi', id: 'climbPositions', label: 'Positions', columns: 2,
                    options: [{ value: 'side', label: 'Side' }, { value: 'middle', label: 'Middle' }],
                },
                { type: 'checkbox', id: 'autoClimbCapable', label: 'Can climb L1 in auto' },
            ],
        },
        {
            id: 'ratings', title: 'Strategy ratings',
            elements: [
                { type: 'rating', id: 'defenseRating', label: 'Defense rating', min: 0, max: 5 },
                { type: 'rating', id: 'deliveryRating', label: 'Delivery rating', min: 0, max: 5 },
                { type: 'checkbox', id: 'minorIssue', label: 'Minor issue noticed' },
                { type: 'checkbox', id: 'majorIssue', label: 'Major issue noticed' },
                { type: 'text', id: 'issueNotes', label: 'Issue details', maxLength: 200, showWhen: a => a.minorIssue === true || a.majorIssue === true },
            ],
        },
        {
            id: 'media', title: 'Photos and notes',
            elements: [
                { type: 'photos', id: 'photos', label: 'Robot photos', max: 4 },
                { type: 'text', id: 'notes', label: 'Notes', maxLength: 400, rows: 3 },
            ],
        },
    ],
};
