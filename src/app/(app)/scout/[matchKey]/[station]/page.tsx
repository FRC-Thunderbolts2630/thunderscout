import { notFound } from 'next/navigation';
import { MatchForm } from '@/app/ui/scout/match-form';
import { STATIONS, type Station } from '@/app/lib/types';

export default async function Page({ params }: { params: Promise<{ matchKey: string; station: string }> }) {
    const { matchKey, station } = await params;
    if (!STATIONS.includes(station as Station)) notFound();
    return <MatchForm matchKey={decodeURIComponent(matchKey)} station={station as Station} />;
}
