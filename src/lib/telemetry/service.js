import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { getClientIp } from '@/lib/supabase/security';
import {
  MAX_PAGES_PER_SESSION,
  SESSION_STALE_MS,
  TELEMETRY_COOKIE_NAME,
  buildPageEventJson,
  computeDurationSeconds,
  escapeRegex,
  isValidSessionId,
  sanitizeIp,
  sanitizePagePath,
  sanitizeText,
  sanitizeUserAgent,
} from './utils';

const SESSIONS_COLLECTION = 'telemetry_sessions';
const LOGS_COLLECTION = 'telemetry_logs';

async function ensureIndexes(db) {
  if (!db || globalThis.__aiclubTelemetryIndexesReady) return;
  try {
    await Promise.all([
      db.collection(SESSIONS_COLLECTION).createIndex({ sessionId: 1 }, { unique: true }),
      db.collection(SESSIONS_COLLECTION).createIndex({ status: 1, lastPulseAt: -1 }),
      db.collection(SESSIONS_COLLECTION).createIndex({ loginAt: -1 }),
      db.collection(SESSIONS_COLLECTION).createIndex({ email: 1 }),
      db.collection(SESSIONS_COLLECTION).createIndex({ ip: 1 }),
      db.collection(LOGS_COLLECTION).createIndex({ time: -1 }),
      db.collection(LOGS_COLLECTION).createIndex({ sessionId: 1, time: -1 }),
      db.collection(LOGS_COLLECTION).createIndex({ eventType: 1, time: -1 }),
      db.collection(LOGS_COLLECTION).createIndex({ email: 1, time: -1 }),
      db.collection(LOGS_COLLECTION).createIndex({ ip: 1, time: -1 }),
    ]);
    globalThis.__aiclubTelemetryIndexesReady = true;
  } catch (err) {
    console.warn('[telemetry] index creation skipped:', err?.message || err);
  }
}

async function getReadyDb() {
  if (!isMongoConfigured()) return null;
  const db = await getMongoDb();
  if (!db) return null;
  await ensureIndexes(db);
  return db;
}

export function getTelemetryCookieValue(request) {
  try {
    const fromReq = request?.cookies?.get?.(TELEMETRY_COOKIE_NAME)?.value;
    if (isValidSessionId(fromReq)) return fromReq.trim();
  } catch {
    // Fallback to next/headers cookies()
  }
  try {
    const fromStore = cookies().get(TELEMETRY_COOKIE_NAME)?.value;
    if (isValidSessionId(fromStore)) return fromStore.trim();
  } catch {
    // Not in request context
  }
  return null;
}

export function attachTelemetryCookie(response, sessionId) {
  if (!response?.cookies || !isValidSessionId(sessionId)) return response;
  response.cookies.set(TELEMETRY_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
  return response;
}

export function clearTelemetryCookie(response) {
  if (!response?.cookies) return response;
  response.cookies.set(TELEMETRY_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export function getRequestClientMeta(request, fallbackPage = '/manali') {
  const ip = sanitizeIp(request ? getClientIp(request) : 'unknown');
  const userAgent = sanitizeUserAgent(request?.headers?.get('user-agent') || 'Unknown');
  const pageHeader = request?.headers?.get('x-admin-page');
  const page = sanitizePagePath(pageHeader || fallbackPage, fallbackPage);
  return { ip, userAgent, page };
}

function serializeSession(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.sessionId || ''),
    sessionId: doc.sessionId || '',
    userId: doc.userId || '',
    email: doc.email || '',
    role: doc.role || '',
    ip: doc.ip || 'unknown',
    userAgent: doc.userAgent || 'Unknown',
    status: doc.status || 'active',
    loginAt: doc.loginAt instanceof Date ? doc.loginAt.toISOString() : doc.loginAt || null,
    logoutAt: doc.logoutAt instanceof Date ? doc.logoutAt.toISOString() : doc.logoutAt || null,
    logoutReason: doc.logoutReason || null,
    lastPulseAt:
      doc.lastPulseAt instanceof Date ? doc.lastPulseAt.toISOString() : doc.lastPulseAt || null,
    durationSeconds:
      typeof doc.durationSeconds === 'number'
        ? doc.durationSeconds
        : computeDurationSeconds(doc.loginAt, doc.logoutAt || doc.lastPulseAt || new Date()),
    currentPage: doc.currentPage || '/manali',
    pages: Array.isArray(doc.pages) ? doc.pages : [],
    actionCount: typeof doc.actionCount === 'number' ? doc.actionCount : 0,
  };
}

function serializeLog(doc) {
  if (!doc) return null;
  const isoTime = doc.time instanceof Date ? doc.time.toISOString() : doc.time || null;
  const page = doc.page || '/manali';
  return {
    id: String(doc._id || ''),
    sessionId: doc.sessionId || '',
    userId: doc.userId || '',
    email: doc.email || '',
    role: doc.role || '',
    ip: doc.ip || 'unknown',
    userAgent: doc.userAgent || 'Unknown',
    eventType: doc.eventType || 'action',
    action: doc.action || '',
    section: doc.section || null,
    page,
    time: isoTime,
    details:
      doc.details && typeof doc.details === 'object'
        ? doc.details
        : buildPageEventJson({ page, time: isoTime }),
  };
}

export async function recordLoginSession({ request, user, role, page = '/manali' }) {
  const sessionId = crypto.randomUUID();
  try {
    const db = await getReadyDb();
    if (!db) return sessionId;

    const now = new Date();
    const isoNow = now.toISOString();
    const meta = getRequestClientMeta(request, page);

    await db.collection(SESSIONS_COLLECTION).insertOne({
      sessionId,
      userId: user?.id || '',
      email: String(user?.email || '').toLowerCase(),
      role: role || 'viewer',
      ip: meta.ip,
      userAgent: meta.userAgent,
      status: 'active',
      loginAt: now,
      logoutAt: null,
      logoutReason: null,
      lastPulseAt: now,
      durationSeconds: 0,
      currentPage: meta.page,
      pages: [
        {
          page: meta.page,
          time: isoNow,
          lastSeenAt: isoNow,
        },
      ],
      actionCount: 0,
    });

    await db.collection(LOGS_COLLECTION).insertOne({
      sessionId,
      userId: user?.id || '',
      email: String(user?.email || '').toLowerCase(),
      role: role || 'viewer',
      ip: meta.ip,
      userAgent: meta.userAgent,
      eventType: 'login',
      action: 'Signed in to admin console',
      section: 'auth',
      page: meta.page,
      time: now,
      details: buildPageEventJson({
        page: meta.page,
        time: isoNow,
        extra: { event: 'login', role: role || 'viewer' },
      }),
    });
  } catch (err) {
    console.warn('[telemetry] recordLoginSession failed:', err?.message || err);
  }
  return sessionId;
}

export async function ensureActiveSession({ request, user, role, page = '/manali' }) {
  const existing = getTelemetryCookieValue(request);
  if (existing) {
    return { sessionId: existing, created: false };
  }
  const sessionId = await recordLoginSession({ request, user, role, page });
  return { sessionId, created: true };
}

export async function recordLoginFailureEvent({ request, email, reason = 'Invalid credentials', page = '/manali' }) {
  try {
    const db = await getReadyDb();
    if (!db) return;

    const now = new Date();
    const isoNow = now.toISOString();
    const meta = getRequestClientMeta(request, page);

    await db.collection(LOGS_COLLECTION).insertOne({
      sessionId: '',
      userId: '',
      email: sanitizeText(String(email || '').toLowerCase(), 160),
      role: 'unauthorized',
      ip: meta.ip,
      userAgent: meta.userAgent,
      eventType: 'login_failed',
      action: `Failed sign-in attempt: ${sanitizeText(reason, 120)}`,
      section: 'auth',
      page: meta.page,
      time: now,
      details: buildPageEventJson({
        page: meta.page,
        time: isoNow,
        extra: { event: 'login_failed', reason: sanitizeText(reason, 120) },
      }),
    });
  } catch (err) {
    console.warn('[telemetry] recordLoginFailureEvent failed:', err?.message || err);
  }
}

export async function recordLogout({
  request,
  user,
  role,
  sessionId,
  reason = 'manual',
  page = '/manali',
}) {
  try {
    const db = await getReadyDb();
    if (!db) return;

    const sid = isValidSessionId(sessionId) ? sessionId : getTelemetryCookieValue(request);
    const now = new Date();
    const isoNow = now.toISOString();
    const meta = getRequestClientMeta(request, page);

    let sessionDoc = null;
    if (sid) {
      sessionDoc = await db.collection(SESSIONS_COLLECTION).findOne({ sessionId: sid });
    }

    const loginAt = sessionDoc?.loginAt || now;
    const durationSeconds = computeDurationSeconds(loginAt, now);

    // Avoid duplicate logout log if the session is already closed
    if (sessionDoc && sessionDoc.status === 'logged_out' && reason === 'tab_closed') {
      return;
    }

    if (sid) {
      await db.collection(SESSIONS_COLLECTION).updateOne(
        { sessionId: sid },
        {
          $set: {
            status: 'logged_out',
            logoutAt: now,
            logoutReason: reason,
            lastPulseAt: now,
            durationSeconds,
            currentPage: meta.page,
          },
          $setOnInsert: {
            userId: user?.id || '',
            email: String(user?.email || '').toLowerCase(),
            role: role || 'viewer',
            ip: meta.ip,
            userAgent: meta.userAgent,
            loginAt: now,
            pages: [{ page: meta.page, time: isoNow, lastSeenAt: isoNow }],
            actionCount: 0,
          },
        },
        { upsert: true }
      );
    }

    const actionLabel =
      reason === 'tab_closed'
        ? 'Left admin console (tab closed / beacon)'
        : 'Signed out manually';

    await db.collection(LOGS_COLLECTION).insertOne({
      sessionId: sid || '',
      userId: user?.id || sessionDoc?.userId || '',
      email: String(user?.email || sessionDoc?.email || '').toLowerCase(),
      role: role || sessionDoc?.role || 'viewer',
      ip: meta.ip,
      userAgent: meta.userAgent,
      eventType: 'logout',
      action: actionLabel,
      section: 'auth',
      page: meta.page,
      time: now,
      details: buildPageEventJson({
        page: meta.page,
        time: isoNow,
        extra: { event: 'logout', reason, durationSeconds },
      }),
    });
  } catch (err) {
    console.warn('[telemetry] recordLogout failed:', err?.message || err);
  }
}

export async function recordPulse({
  request,
  user,
  role,
  sessionId,
  page = '/manali',
  section = null,
  closing = false,
}) {
  const sid = isValidSessionId(sessionId) ? sessionId : getTelemetryCookieValue(request) || crypto.randomUUID();
  const safePage = sanitizePagePath(page, '/manali');

  if (closing) {
    await recordLogout({
      request,
      user,
      role,
      sessionId: sid,
      reason: 'tab_closed',
      page: safePage,
    });
    return { ok: true, sessionId: sid, status: 'logged_out' };
  }

  try {
    const db = await getReadyDb();
    if (!db) {
      return { ok: false, configured: false, sessionId: sid };
    }

    const now = new Date();
    const isoNow = now.toISOString();
    const meta = getRequestClientMeta(request, safePage);
    const collection = db.collection(SESSIONS_COLLECTION);
    const existing = await collection.findOne({ sessionId: sid });

    if (!existing) {
      await collection.insertOne({
        sessionId: sid,
        userId: user?.id || '',
        email: String(user?.email || '').toLowerCase(),
        role: role || 'viewer',
        ip: meta.ip,
        userAgent: meta.userAgent,
        status: 'active',
        loginAt: now,
        logoutAt: null,
        logoutReason: null,
        lastPulseAt: now,
        durationSeconds: 0,
        currentPage: safePage,
        pages: [{ page: safePage, time: isoNow, lastSeenAt: isoNow }],
        actionCount: 0,
      });

      await db.collection(LOGS_COLLECTION).insertOne({
        sessionId: sid,
        userId: user?.id || '',
        email: String(user?.email || '').toLowerCase(),
        role: role || 'viewer',
        ip: meta.ip,
        userAgent: meta.userAgent,
        eventType: 'login',
        action: 'Session started (pulse)',
        section: section || 'auth',
        page: safePage,
        time: now,
        details: buildPageEventJson({
          page: safePage,
          time: isoNow,
          extra: { event: 'session_started_via_pulse', section: section || null },
        }),
      });

      return { ok: true, sessionId: sid, status: 'active', time: isoNow, page: safePage };
    }

    const previousPage = existing.currentPage || '';
    const pageChanged = previousPage !== safePage;
    const pages = Array.isArray(existing.pages) ? [...existing.pages] : [];

    if (pages.length > 0 && pages[pages.length - 1]?.page === safePage) {
      pages[pages.length - 1] = {
        ...pages[pages.length - 1],
        lastSeenAt: isoNow,
      };
    } else {
      pages.push({ page: safePage, time: isoNow, lastSeenAt: isoNow });
      if (pages.length > MAX_PAGES_PER_SESSION) {
        pages.splice(0, pages.length - MAX_PAGES_PER_SESSION);
      }
    }

    const durationSeconds = computeDurationSeconds(existing.loginAt || now, now);

    await collection.updateOne(
      { sessionId: sid },
      {
        $set: {
          status: 'active',
          logoutAt: null,
          logoutReason: null,
          lastPulseAt: now,
          currentPage: safePage,
          pages,
          durationSeconds,
          ip: meta.ip,
          userAgent: meta.userAgent,
          role: role || existing.role || 'viewer',
        },
      }
    );

    if (pageChanged) {
      await db.collection(LOGS_COLLECTION).insertOne({
        sessionId: sid,
        userId: user?.id || existing.userId || '',
        email: String(user?.email || existing.email || '').toLowerCase(),
        role: role || existing.role || 'viewer',
        ip: meta.ip,
        userAgent: meta.userAgent,
        eventType: 'page_view',
        action: `Viewed ${safePage}`,
        section: section ? sanitizeText(section, 60) : null,
        page: safePage,
        time: now,
        details: buildPageEventJson({
          page: safePage,
          time: isoNow,
          extra: {
            previousPage: previousPage || null,
            section: section ? sanitizeText(section, 60) : null,
          },
        }),
      });
    }

    return { ok: true, sessionId: sid, status: 'active', time: isoNow, page: safePage };
  } catch (err) {
    console.warn('[telemetry] recordPulse failed:', err?.message || err);
    return { ok: false, error: err?.message || 'Pulse failed', sessionId: sid };
  }
}

export async function logAdminAction({
  request,
  auth,
  action,
  section = null,
  page = null,
  eventType = 'action',
  details = {},
}) {
  try {
    const db = await getReadyDb();
    if (!db) return;

    const fallbackPage = section ? `/manali#${section}` : '/manali';
    const meta = getRequestClientMeta(request, page || fallbackPage);
    const sid = getTelemetryCookieValue(request) || '';
    const now = new Date();
    const isoNow = now.toISOString();

    const cleanDetails = buildPageEventJson({
      page: meta.page,
      time: isoNow,
      extra: details && typeof details === 'object' ? details : {},
    });

    await db.collection(LOGS_COLLECTION).insertOne({
      sessionId: sid,
      userId: auth?.user?.id || '',
      email: String(auth?.user?.email || '').toLowerCase(),
      role: auth?.adminRecord?.role || 'viewer',
      ip: meta.ip,
      userAgent: meta.userAgent,
      eventType,
      action: sanitizeText(action, 240),
      section: section ? sanitizeText(section, 60) : null,
      page: meta.page,
      time: now,
      details: cleanDetails,
    });

    if (sid) {
      await db.collection(SESSIONS_COLLECTION).updateOne(
        { sessionId: sid },
        {
          $set: {
            lastPulseAt: now,
            currentPage: meta.page,
            status: 'active',
          },
          $inc: { actionCount: 1 },
        }
      );
    }
  } catch (err) {
    console.warn('[telemetry] logAdminAction failed:', err?.message || err);
  }
}

export async function reconcileStaleSessions(db) {
  const cutoff = new Date(Date.now() - SESSION_STALE_MS);
  const sessionsCol = db.collection(SESSIONS_COLLECTION);
  const logsCol = db.collection(LOGS_COLLECTION);

  const stale = await sessionsCol
    .find({ status: 'active', lastPulseAt: { $lt: cutoff } })
    .limit(200)
    .toArray();

  if (!stale.length) return 0;

  const logoutLogs = [];
  for (const s of stale) {
    const endAt = s.lastPulseAt instanceof Date ? s.lastPulseAt : new Date(s.lastPulseAt || Date.now());
    const durationSeconds = computeDurationSeconds(s.loginAt || endAt, endAt);
    const isoEnd = endAt.toISOString();

    await sessionsCol.updateOne(
      { _id: s._id, status: 'active' },
      {
        $set: {
          status: 'expired',
          logoutAt: endAt,
          logoutReason: 'pulse_timeout',
          durationSeconds,
        },
      }
    );

    logoutLogs.push({
      sessionId: s.sessionId || '',
      userId: s.userId || '',
      email: s.email || '',
      role: s.role || 'viewer',
      ip: s.ip || 'unknown',
      userAgent: s.userAgent || 'Unknown',
      eventType: 'logout',
      action: 'Session ended (pulse timeout)',
      section: 'auth',
      page: s.currentPage || '/manali',
      time: endAt,
      details: buildPageEventJson({
        page: s.currentPage || '/manali',
        time: isoEnd,
        extra: {
          event: 'logout',
          reason: 'pulse_timeout',
          durationSeconds,
        },
      }),
    });
  }

  if (logoutLogs.length) {
    await logsCol.insertMany(logoutLogs);
  }
  return stale.length;
}

export async function queryTelemetry({
  q = '',
  type = 'all',
  status = 'all',
  sessionId = '',
  limit = 150,
} = {}) {
  if (!isMongoConfigured()) {
    return {
      configured: false,
      connected: false,
      error: 'MONGODB_URI is not configured in the server environment (.env.local / Vercel).',
      summary: { activeNow: 0, totalSessions: 0, totalLogs: 0, uniqueIps: 0, failedLogins: 0 },
      sessions: [],
      logs: [],
    };
  }

  const db = await getReadyDb();
  await reconcileStaleSessions(db);

  const safeLimit = Math.min(Math.max(Number(limit) || 150, 10), 300);
  const trimmedQ = String(q || '').trim();
  const regex = trimmedQ ? new RegExp(escapeRegex(trimmedQ), 'i') : null;

  const sessionFilter = {};
  if (status && status !== 'all' && ['active', 'logged_out', 'expired'].includes(status)) {
    sessionFilter.status = status;
  }
  if (sessionId && isValidSessionId(sessionId)) {
    sessionFilter.sessionId = sessionId.trim();
  }
  if (regex) {
    sessionFilter.$or = [
      { email: regex },
      { ip: regex },
      { currentPage: regex },
      { sessionId: regex },
      { 'pages.page': regex },
    ];
  }

  const logFilter = {};
  if (
    type &&
    type !== 'all' &&
    ['login', 'logout', 'action', 'page_view', 'login_failed'].includes(type)
  ) {
    logFilter.eventType = type;
  }
  if (sessionId && isValidSessionId(sessionId)) {
    logFilter.sessionId = sessionId.trim();
  }
  if (regex) {
    logFilter.$or = [
      { email: regex },
      { ip: regex },
      { action: regex },
      { page: regex },
      { sessionId: regex },
      { section: regex },
    ];
  }

  const sessionsCol = db.collection(SESSIONS_COLLECTION);
  const logsCol = db.collection(LOGS_COLLECTION);

  const [
    rawSessions,
    rawLogs,
    activeNow,
    totalSessions,
    totalLogs,
    failedLogins,
    distinctSessionIps,
    distinctLogIps,
  ] = await Promise.all([
    sessionsCol.find(sessionFilter).sort({ lastPulseAt: -1, loginAt: -1 }).limit(safeLimit).toArray(),
    logsCol.find(logFilter).sort({ time: -1 }).limit(safeLimit).toArray(),
    sessionsCol.countDocuments({ status: 'active' }),
    sessionsCol.countDocuments({}),
    logsCol.countDocuments({}),
    logsCol.countDocuments({ eventType: 'login_failed' }),
    sessionsCol.distinct('ip'),
    logsCol.distinct('ip'),
  ]);

  const uniqueIpSet = new Set(
    [...distinctSessionIps, ...distinctLogIps].filter((ip) => ip && ip !== 'unknown')
  );

  return {
    configured: true,
    connected: true,
    summary: {
      activeNow,
      totalSessions,
      totalLogs,
      uniqueIps: uniqueIpSet.size,
      failedLogins,
    },
    sessions: rawSessions.map(serializeSession),
    logs: rawLogs.map(serializeLog),
  };
}
