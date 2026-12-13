import type { FormDefinition } from '../types';

export const FORM_VERSION = '2026.1';

const delivering = (a: Record<string, unknown>) => Number(a.deliveryFuel ?? 0) > 0 || a.deliveryActive === true || a.deliveryInactive === true;

export const matchForm: FormDefinition = {
    version: FORM_VERSION,
    sections: [
        {
            id: 'pregame', title: 'Pre-game', stage: 'pregame',
            elements: [
                { type: 'checkbox', id: 'robotNoShow', label: 'Robot did not show', hint: 'Robot never moved or was not on the field. All scoring stays at zero.' },
            ],
        },
        {
            id: 'auto', title: 'Autonomous', stage: 'auto', description: 'First 20 seconds.',
            elements: [
                { type: 'counter', id: 'autoFuel', label: 'Auto fuel scored', steps: [1, 5, 10], min: 0, max: 150 },
                {
                    type: 'segmented', id: 'autoClimb', label: 'Auto climb',
                    options: [
                        { value: 'none', label: 'Did not' },
                        { value: 'failed', label: 'Failed' },
                        { value: 'l1_side', label: 'L1 side' },
                        { value: 'l1_middle', label: 'L1 middle' },
                    ],
                },
            ],
        },
        {
            id: 'teleop', title: 'Teleop', stage: 'teleop', description: 'Fuel scored in the HUB while it is active.',
            elements: [
                { type: 'counter', id: 'teleopFuel', label: 'Fuel scored', steps: [1, 5, 10], min: 0, max: 400 },
                { type: 'counter', id: 'deliveryFuel', label: 'Delivery fuel (passed to the other side)', steps: [1, 5, 10], min: 0, max: 300, accent: 'info' },
                { type: 'checkbox', id: 'deliveryActive', label: 'Delivered while hub active', showWhen: delivering },
                { type: 'checkbox', id: 'deliveryInactive', label: 'Delivered while hub inactive', showWhen: delivering },
                { type: 'checkbox', id: 'deliveryOtherSide', label: 'Delivered to the other side of the field', showWhen: delivering },
            ],
        },
        {
            id: 'endgame', title: 'Endgame', stage: 'endgame',
            elements: [
                {
                    type: 'segmented', id: 'endClimb', label: 'Tower climb', required: true, columns: 2,
                    options: [
                        { value: 'none', label: "Didn't climb" },
                        { value: 'failed', label: 'Failed' },
                        { value: 'l1_middle', label: 'L1 middle', hint: '10 pts' },
                        { value: 'l1_side', label: 'L1 side', hint: '10 pts' },
                        { value: 'l2_middle', label: 'L2 middle', hint: '20 pts' },
                        { value: 'l2_side', label: 'L2 side', hint: '20 pts' },
                        { value: 'l3_middle', label: 'L3 middle', hint: '30 pts' },
                        { value: 'l3_side', label: 'L3 side', hint: '30 pts' },
                    ],
                },
            ],
        },
        {
            id: 'post', title: 'After the match', stage: 'post',
            elements: [
                {
                    type: 'segmented', id: 'defense', label: 'Defense', required: true,
                    options: [
                        { value: 'none', label: 'None' },
                        { value: 'inactive_only', label: 'During inactive hub' },
                        { value: 'both', label: 'Active and inactive' },
                    ],
                },
                { type: 'rating', id: 'defenseRating', label: 'Defense rating', min: 0, max: 5, showWhen: a => a.defense !== undefined && a.defense !== 'none' },
                { type: 'rating', id: 'deliveryRating', label: 'Delivery rating', min: 0, max: 5, showWhen: delivering },
                {
                    type: 'segmented', id: 'robotFreeze', label: 'Robot freeze', required: true,
                    options: [
                        { value: 'none', label: 'No freeze' },
                        { value: 'recovered', label: 'Froze, recovered' },
                        { value: 'not_recovered', label: 'Froze, not recovered' },
                    ],
                },
                { type: 'checkbox', id: 'robotStuck', label: 'Got stuck on fuel' },
                { type: 'checkbox', id: 'robotFoul', label: 'Committed a foul' },
                {
                    type: 'text', id: 'notes', label: 'Notes', maxLength: 280, rows: 2,
                    hint: 'Short. What a strategist cannot see in the numbers.',
                    quickNotes: ['Fast cycles', 'Good defense', 'Dropped fuel', 'Tippy', 'Slow intake', 'Great driver'],
                },
            ],
        },
    ],
};
