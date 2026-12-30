export const TELEMETRY_COOKIE_NAME = 'aiclub_telemetry_sid';
export const PULSE_INTERVAL_MS = 30 * 1000; // 30 seconds
export const SESSION_STALE_MS = 2 * 60 * 1000; // 2 minutes without pulse => timed out
export const MAX_PAGES_PER_SESSION = 100;

const SESSION_ID_RE = /^[a-zA-Z0-9-]{8,80}$/;

export function isValidSessionId(value) {
  return typeof value === 'string' && SESSION_ID_RE.test(value.trim());
}

export function sanitizePagePath(raw, fallback = '/manali') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return fallback;
  const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return normalized.slice(0, 200);
}

export function sanitizeUserAgent(raw) {
  if (typeof raw !== 'string') return 'Unknown';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, 300) : 'Unknown';
}

export function sanitizeIp(raw) {
  if (typeof raw !== 'string') return 'unknown';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, 64) : 'unknown';
}

export function sanitizeText(raw, maxLen = 240) {
  if (raw == null) return '';
  return String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function escapeRegex(value) {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds the canonical JSON payload storing time and page for telemetry logs.
 */
export function buildPageEventJson({ page, time, extra = {} }) {
  const isoTime = time instanceof Date ? time.toISOString() : String(time || new Date().toISOString());
  const safePage = sanitizePagePath(page, '/manali');
  return {
    ...extra,
    time: isoTime,
    page: safePage,
  };
}

export function computeDurationSeconds(loginAt, endAt) {
  const startMs = loginAt instanceof Date ? loginAt.getTime() : Date.parse(loginAt);
  const endMs = endAt instanceof Date ? endAt.getTime() : Date.parse(endAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const remSec = total % 60;
  if (mins < 60) return remSec ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

export function isSessionStale(lastPulseAt, nowMs = Date.now(), thresholdMs = SESSION_STALE_MS) {
  const pulseMs = lastPulseAt instanceof Date ? lastPulseAt.getTime() : Date.parse(lastPulseAt);
  if (!Number.isFinite(pulseMs)) return true;
  return nowMs - pulseMs > thresholdMs;
}

export function formatUserAgentShort(ua) {
  const raw = String(ua || '');
  if (!raw || raw === 'Unknown') return 'Unknown device';

  let browser = 'Browser';
  if (/Edg\//i.test(raw)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(raw)) browser = 'Opera';
  else if (/Chrome\//i.test(raw) && !/Chromium/i.test(raw)) browser = 'Chrome';
  else if (/Firefox\//i.test(raw)) browser = 'Firefox';
  else if (/Safari\//i.test(raw) && !/Chrome/i.test(raw)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/Windows/i.test(raw)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(raw)) os = 'iOS';
  else if (/Android/i.test(raw)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(raw)) os = 'macOS';
  else if (/Linux/i.test(raw)) os = 'Linux';

  return `${browser} · ${os}`;
}

function csvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildTelemetryLogsCsv(logs = []) {
  const header = ['Time', 'Event Type', 'Email', 'Role', 'IP Address', 'Page', 'Action', 'Session ID', 'JSON Details'];
  const lines = [header.map(csvCell).join(',')];
  for (const row of logs) {
    lines.push(
      [
        row.time || '',
        row.eventType || '',
        row.email || '',
        row.role || '',
        row.ip || '',
        row.page || '',
        row.action || '',
        row.sessionId || '',
        JSON.stringify(row.details || { time: row.time, page: row.page }),
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export function buildTelemetrySessionsCsv(sessions = []) {
  const header = [
    'Session ID',
    'Status',
    'Email',
    'Role',
    'IP Address',
    'Login At',
    'Logout At',
    'Logout Reason',
    'Last Pulse At',
    'Duration (s)',
    'Current Page',
    'Action Count',
    'Pages JSON',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const s of sessions) {
    lines.push(
      [
        s.sessionId || '',
        s.status || '',
        s.email || '',
        s.role || '',
        s.ip || '',
        s.loginAt || '',
        s.logoutAt || '',
        s.logoutReason || '',
        s.lastPulseAt || '',
        s.durationSeconds ?? 0,
        s.currentPage || '',
        s.actionCount ?? 0,
        JSON.stringify(s.pages || []),
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
