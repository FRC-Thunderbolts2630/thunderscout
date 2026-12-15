import { redirect } from 'next/navigation';
import { pitHref } from '@/app/lib/routes';

/** Old deep link: forward to the static pit page that works offline. */
export default async function Page({ params }: { params: Promise<{ team: string }> }) {
    const team = Number((await params).team);
    if (!Number.isInteger(team) || team <= 0) redirect('/pit');
    redirect(pitHref(team));
}
