import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    return NextResponse.json({ ok: true, app: 'thunderscout', time: new Date().toISOString() });
}
