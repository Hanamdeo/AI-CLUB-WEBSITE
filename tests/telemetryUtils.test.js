import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_STALE_MS,
  buildPageEventJson,
  buildTelemetryLogsCsv,
  buildTelemetrySessionsCsv,
  computeDurationSeconds,
  escapeRegex,
  formatDuration,
  formatUserAgentShort,
  isSessionStale,
  isValidSessionId,
  sanitizeIp,
  sanitizePagePath,
} from '../src/lib/telemetry/utils.js';

test('buildPageEventJson stores canonical time and page structure', () => {
  const iso = '2026-12-30T02:20:00.000Z';
  const payload = buildPageEventJson({
    page: 'manali#events',
    time: iso,
    extra: { operation: 'update', recordId: 'workshop-1' },
  });
  assert.deepEqual(payload, {
    operation: 'update',
    recordId: 'workshop-1',
    time: iso,
    page: '/manali#events',
  });
});

test('sanitizePagePath normalizes paths and strips control characters', () => {
  assert.equal(sanitizePagePath('manali#telemetry'), '/manali#telemetry');
  assert.equal(sanitizePagePath('/manali#events\r\n\t'), '/manali#events');
  assert.equal(sanitizePagePath(''), '/manali');
  assert.equal(sanitizePagePath(null, '/manali#fallback'), '/manali#fallback');
});

test('sanitizeIp and isValidSessionId validate inputs safely', () => {
  assert.equal(sanitizeIp('203.0.113.42\n'), '203.0.113.42');
  assert.equal(sanitizeIp(''), 'unknown');
  assert.equal(isValidSessionId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidSessionId('bad id!'), false);
  assert.equal(isValidSessionId('short'), false);
});

test('duration and staleness helpers calculate login/logout metrics accurately', () => {
  const start = '2026-12-30T02:00:00.000Z';
  const end = '2026-12-30T02:05:30.000Z';
  assert.equal(computeDurationSeconds(start, end), 330);
  assert.equal(computeDurationSeconds(end, start), 0);
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(330), '5m 30s');
  assert.equal(formatDuration(3720), '1h 2m');

  const now = Date.parse('2026-12-30T02:10:00.000Z');
  assert.equal(isSessionStale('2026-12-30T02:09:00.000Z', now, SESSION_STALE_MS), false);
  assert.equal(isSessionStale('2026-12-30T02:07:00.000Z', now, SESSION_STALE_MS), true);
});

test('escapeRegex prevents regex injection and formatUserAgentShort parses common browsers', () => {
  assert.equal(escapeRegex('10.0.0.1+(test)?'), '10\\.0\\.0\\.1\\+\\(test\\)\\?');
  assert.equal(
    formatUserAgentShort('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36'),
    'Chrome · Windows'
  );
  assert.equal(
    formatUserAgentShort('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1'),
    'Safari · iOS'
  );
});

test('CSV builders escape formula-like values safely', () => {
  const logsCsv = buildTelemetryLogsCsv([
    {
      time: '2026-12-30T02:20:00.000Z',
      eventType: 'action',
      email: 'admin@mitsgwl.ac.in',
      role: 'superadmin',
      ip: '127.0.0.1',
      page: '/manali#events',
      action: '=cmd|calc',
      sessionId: '550e8400-e29b-41d4-a716-446655440000',
      details: { time: '2026-12-30T02:20:00.000Z', page: '/manali#events' },
    },
  ]);
  assert.match(logsCsv, /"'=cmd\|calc"/);

  const sessionsCsv = buildTelemetrySessionsCsv([
    {
      sessionId: '550e8400-e29b-41d4-a716-446655440000',
      status: 'logged_out',
      email: 'admin@mitsgwl.ac.in',
      role: 'superadmin',
      ip: '127.0.0.1',
      loginAt: '2026-12-30T02:00:00.000Z',
      logoutAt: '2026-12-30T02:10:00.000Z',
      logoutReason: 'manual',
      lastPulseAt: '2026-12-30T02:10:00.000Z',
      durationSeconds: 600,
      currentPage: '/manali#telemetry',
      actionCount: 3,
      pages: [{ page: '/manali#telemetry', time: '2026-12-30T02:05:00.000Z' }],
    },
  ]);
  assert.match(sessionsCsv, /"logged_out"/);
  assert.match(sessionsCsv, /"manual"/);
});
