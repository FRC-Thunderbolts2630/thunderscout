import { PicklistEditor } from '@/app/ui/picklist/picklist-editor';

/** One picklist: order, picks, notes and formulas over the Teams page's live numbers. */
export default async function PicklistPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <PicklistEditor key={id} id={id} />;
}
