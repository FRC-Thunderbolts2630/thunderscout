import { notFound } from 'next/navigation';
import { PitForm } from '@/app/ui/pit/pit-form';

export default async function Page({ params }: { params: Promise<{ team: string }> }) {
    const team = Number((await params).team);
    if (!Number.isInteger(team) || team <= 0) notFound();
    return <PitForm team={team} />;
}
