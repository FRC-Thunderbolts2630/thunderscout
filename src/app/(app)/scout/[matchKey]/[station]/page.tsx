import { redirect } from 'next/navigation';
import { slotHref } from '@/app/lib/routes';

/** Old deep link: forward to the static slot page that works offline. */
export default async function Page({ params }: { params: Promise<{ matchKey: string; station: string }> }) {
    const { matchKey, station } = await params;
    redirect(slotHref(decodeURIComponent(matchKey), station));
}
