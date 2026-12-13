'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Submitted } from '@/app/ui/scout/submitted-view';

export default function SubmittedPage() {
    return <Suspense fallback={null}><SubmittedRoute /></Suspense>;
}

function SubmittedRoute() {
    const id = useSearchParams().get('report') ?? '';
    return <Submitted id={id} />;
}
