import type { PicklistRow } from './types';

// Columns with special handling that are never stored as regular metrics.
export const STRUCTURAL_FIELDS = ['Picklist Order', 'Team'];

/** Normalized key under which a column's values are stored on each row. */
export const fieldKey = (fieldName: string): string => {
    if (fieldName === 'Team') return 'teamNumber';
    if (fieldName === 'Picklist Order') return 'picklistOrder';
    return fieldName.toLowerCase().replace(/\s+/g, '');
};

/** Read a column's value from a row (falls back to a case-insensitive key match). */
export const getFieldValue = (row: PicklistRow, fieldName: string): number | string | undefined => {
    const key = fieldKey(fieldName);
    if (key in row) return row[key];
    const match = Object.keys(row).find(k => k.toLowerCase() === key.toLowerCase());
    return match ? row[match] : undefined;
};
