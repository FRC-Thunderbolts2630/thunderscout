import { MatchPreview } from '@/app/ui/analytics/match-preview';

export default async function Page({ params }: { params: Promise<{ matchKey: string }> }) {
    const { matchKey } = await params;
    return <MatchPreview matchKey={decodeURIComponent(matchKey)} />;
}
