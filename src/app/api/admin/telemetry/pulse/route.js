import { requireSupabaseAdmin } from '@/lib/supabase/server';
import { adminJson, verifySameOrigin } from '@/lib/supabase/security';
import {
  attachTelemetryCookie,
  clearTelemetryCookie,
  getTelemetryCookieValue,
  recordPulse,
} from '@/lib/telemetry/service';
import { isValidSessionId, sanitizePagePath, sanitizeText } from '@/lib/telemetry/utils';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return adminJson({ error: originCheck.reason }, { status: 403 });
  }

  const auth = await requireSupabaseAdmin();
  if (!auth.ok) {
    return adminJson({ error: auth.reason || 'Unauthorized' }, { status: auth.status || 401 });
  }

  let body = {};
  try {
    const raw = await request.text();
    if (raw && raw.length <= 8192) {
      body = JSON.parse(raw);
    }
  } catch {
    body = {};
  }

  const page = sanitizePagePath(body?.page || '/manali', '/manali');
  const section = body?.section ? sanitizeText(body.section, 60) : null;
  const closing = Boolean(body?.closing);
  const existingCookieSid = getTelemetryCookieValue(request);
  const bodySid = isValidSessionId(body?.sessionId) ? body.sessionId.trim() : null;
  const sessionId = existingCookieSid || bodySid || null;

  const result = await recordPulse({
    request,
    user: auth.user,
    role: auth.adminRecord.role,
    sessionId,
    page,
    section,
    closing,
  });

  const response = adminJson({
    ok: Boolean(result.ok),
    configured: result.configured !== false,
    status: result.status || 'active',
    time: result.time || new Date().toISOString(),
    page,
  });

  if (closing) {
    clearTelemetryCookie(response);
  } else if (result.sessionId && result.sessionId !== existingCookieSid) {
    attachTelemetryCookie(response, result.sessionId);
  }

  return response;
}
