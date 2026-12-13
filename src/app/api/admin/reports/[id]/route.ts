import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getMatchReport, updateMatchReport } from '@/app/lib/db/reports';
import { gameForYear } from '@/game';
import { updateReportSchema } from '../schema';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageScouting');
        const id = (await params).id;
        const { data, error } = await parseBody(request, updateReportSchema);
        if (error) return error;
        const existing = await getMatchReport(id);
        if (!existing) return jsonError('Report not found.', 404);
        const patch: Parameters<typeof updateMatchReport>[1] = {};
        if (data.data) {
            const game = gameForYear(existing.gameYear);
            const parsed = game.answersSchema.safeParse(data.data);
            if (!parsed.success) return jsonError(`Invalid answers: ${parsed.error.issues[0]?.message}`, 400);
            patch.data = parsed.data as Record<string, unknown>;
            patch.derived = game.computeDerived(parsed.data);
        }
        if (data.status) { patch.status = data.status; if (data.status === 'submitted') patch.flagReason = null; }
        if (data.flagReason !== undefined) patch.flagReason = data.flagReason;
        if (data.teamNumber) patch.teamNumber = data.teamNumber;
        const r = await updateMatchReport(id, patch, data.version);
        if (r === 'conflict') return jsonError('Someone else changed this report. Reload and try again.', 409, { reason: 'version_conflict' });
        if (!r) return jsonError('Report not found.', 404);
        return NextResponse.json({ report: r });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the report.');
    }
}
