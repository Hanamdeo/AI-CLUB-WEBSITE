import { NextResponse } from 'next/server';
import { requireSupabaseAdmin } from '@/lib/supabase/server';
import { hasPermission } from '@/lib/supabase/permissions';
import { adminJson } from '@/lib/supabase/security';
import { queryTelemetry } from '@/lib/telemetry/service';
import { buildTelemetryLogsCsv, buildTelemetrySessionsCsv } from '@/lib/telemetry/utils';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireSupabaseAdmin();
  if (!auth.ok) {
    return adminJson({ error: auth.reason || 'Unauthorized' }, { status: auth.status || 401 });
  }
  if (!hasPermission(auth.adminRecord, 'can_manage_users')) {
    return adminJson(
      { error: 'Only users with Manage Users permission can view telemetry.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') || '';
  const type = searchParams.get('type') || 'all';
  const status = searchParams.get('status') || 'all';
  const sessionId = searchParams.get('sessionId') || '';
  const view = searchParams.get('view') || 'logs';
  const format = searchParams.get('format') || '';
  const limit = Number(searchParams.get('limit') || 150);

  try {
    const data = await queryTelemetry({ q, type, status, sessionId, limit });

    if (format === 'json') {
      const payload = {
        exportedAt: new Date().toISOString(),
        summary: data.summary,
        sessions: data.sessions,
        logs: data.logs,
      };
      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="aiclub-telemetry-${new Date().toISOString().slice(0, 10)}.json"`,
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (format === 'csv') {
      const isSessions = view === 'sessions';
      const csv = isSessions
        ? buildTelemetrySessionsCsv(data.sessions)
        : buildTelemetryLogsCsv(data.logs);
      const name = isSessions ? 'sessions' : 'logs';
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="aiclub-telemetry-${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
          'Cache-Control': 'no-store, private',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    return adminJson({ ok: true, ...data });
  } catch (err) {
    return adminJson(
      {
        ok: false,
        configured: true,
        connected: false,
        error: err?.message || 'Failed to connect to MongoDB telemetry store.',
        summary: { activeNow: 0, totalSessions: 0, totalLogs: 0, uniqueIps: 0, failedLogins: 0 },
        sessions: [],
        logs: [],
      },
      { status: 500 }
    );
  }
}
