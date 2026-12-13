import { notFound } from 'next/navigation';
import { TeamDetail } from '@/app/ui/analytics/team-detail';

export default async function Page({ params }: { params: Promise<{ team: string }> }) {
    const team = Number((await params).team);
    if (!Number.isInteger(team) || team <= 0) notFound();
    return <TeamDetail team={team} />;
}
