'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Braces,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  Globe,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import RobotFace from '@/components/ui/RobotFace';
import { formatDuration, formatUserAgentShort } from '@/lib/telemetry/utils';

const LOG_TYPE_CHIPS = [
  ['all', 'All events'],
  ['login', 'Logins'],
  ['logout', 'Logouts'],
  ['action', 'Actions'],
  ['page_view', 'Page views'],
  ['login_failed', 'Failed logins'],
];

const SESSION_STATUS_CHIPS = [
  ['all', 'All sessions'],
  ['active', 'Online'],
  ['logged_out', 'Logged out'],
  ['expired', 'Timed out'],
];

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function formatRelative(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function logoutReasonLabel(reason) {
  if (reason === 'manual') return 'Manual sign out';
  if (reason === 'tab_closed') return 'Tab closed';
  if (reason === 'pulse_timeout') return 'Pulse timeout';
  return reason || 'Ended';
}

function eventBadgeLabel(type) {
  switch (type) {
    case 'login':
      return 'LOGIN';
    case 'logout':
      return 'LOGOUT';
    case 'page_view':
      return 'PAGE VIEW';
    case 'login_failed':
      return 'FAILED';
    default:
      return 'ACTION';
  }
}

export default function TelemetryPanel({ onSignOut, onFlash }) {
  const [view, setView] = useState('sessions');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sessionFilter, setSessionFilter] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [connected, setConnected] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [summary, setSummary] = useState({
    activeNow: 0,
    totalSessions: 0,
    totalLogs: 0,
    uniqueIps: 0,
    failedLogins: 0,
  });
  const [sessions, setSessions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [lastFetchedAt, setLastFetchedAt] = useState(null);
  const [inspectItem, setInspectItem] = useState(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 260);
    return () => window.clearTimeout(id);
  }, [query]);

  const loadTelemetry = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedQuery) params.set('q', debouncedQuery);
        if (typeFilter !== 'all') params.set('type', typeFilter);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (sessionFilter) params.set('sessionId', sessionFilter);
        params.set('limit', '150');

        const res = await fetch(`/api/admin/telemetry?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();

        setConfigured(data.configured !== false);
        setConnected(Boolean(data.connected));
        setErrorMsg(data.error || '');
        setSummary(
          data.summary || {
            activeNow: 0,
            totalSessions: 0,
            totalLogs: 0,
            uniqueIps: 0,
            failedLogins: 0,
          }
        );
        setSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setLastFetchedAt(new Date().toISOString());

        if (!res.ok && data.configured !== false && !silent) {
          onFlash('error', data.error || 'Could not load telemetry data.');
        }
      } catch (err) {
        setConnected(false);
        setErrorMsg(err?.message || 'Could not reach telemetry API.');
        if (!silent) onFlash('error', err?.message || 'Could not reach telemetry API.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [debouncedQuery, onFlash, sessionFilter, statusFilter, typeFilter]
  );

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTelemetry({ silent: true });
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadTelemetry]);

  useEffect(() => {
    if (!inspectItem) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setInspectItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectItem]);

  function exportUrl(format) {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set('q', debouncedQuery);
    if (typeFilter !== 'all') params.set('type', typeFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (sessionFilter) params.set('sessionId', sessionFilter);
    params.set('view', view);
    params.set('format', format);
    return `/api/admin/telemetry?${params.toString()}`;
  }

  async function copyJson(obj) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
      onFlash('success', 'Copied JSON payload to clipboard.');
    } catch {
      onFlash('error', 'Could not copy to clipboard.');
    }
  }

  return (
    <section className="admin-main">
      <header className="admin-topbar">
        <div className="admin-breadcrumb">
          <span>ADMIN</span>
          <ChevronRight size={13} />
          <strong>TELEMETRY</strong>
        </div>
        <div className="admin-top-actions">
          <span
            className={`admin-local-pill ${
              !configured || !connected ? 'admin-telemetry-pill-warn' : ''
            }`}
          >
            <span
              className={`admin-live-dot ${
                !configured || !connected ? 'is-offline' : ''
              }`}
            />
            {!configured
              ? 'MONGODB NOT SET'
              : !connected
                ? 'MONGODB OFFLINE'
                : autoRefresh
                  ? 'LIVE · 15S SYNC'
                  : 'MONGODB CONNECTED'}
          </span>
          <button type="button" className="admin-logout" onClick={onSignOut}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <div className="admin-main-scroll">
        <div className="admin-content">
          <div className="admin-heading-row">
            <div className="admin-heading-main">
              <RobotFace variant="analytical" size={52} className="admin-heading-robo" />
              <div>
                <div className="admin-kicker">
                  SECURITY <span>·</span> MONGODB AUDIT &amp; PULSE TRACKING
                </div>
                <h1>TELEMETRY</h1>
                <p>
                  Track admin IP addresses, login/logout times via background pulse, pages visited, and action logs stored as JSON in MongoDB.
                </p>
              </div>
            </div>
            <div className="admin-heading-actions admin-telemetry-head-actions">
              <button
                type="button"
                className={`admin-secondary-button ${autoRefresh ? 'is-active' : ''}`}
                onClick={() => setAutoRefresh((v) => !v)}
                title="Toggle 15-second live polling"
              >
                <Activity size={13} />
                {autoRefresh ? 'Auto: ON' : 'Auto: OFF'}
              </button>
              <a
                href={exportUrl('json')}
                className="admin-secondary-button"
                download
                title="Download telemetry as JSON"
              >
                <Download size={13} />
                JSON
              </a>
              <a
                href={exportUrl('csv')}
                className="admin-secondary-button"
                download
                title={`Download ${view} as CSV`}
              >
                <Download size={13} />
                CSV
              </a>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => loadTelemetry()}
                disabled={loading}
              >
                <RefreshCw size={13} className={loading ? 'admin-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>

          <div className="admin-divider" />

          {(!configured || !connected) && (
            <div className="admin-rbac-notice">
              <Database size={16} />
              <div>
                <strong>
                  {!configured
                    ? 'Configure MongoDB to enable telemetry storage'
                    : 'Unable to reach MongoDB'}
                </strong>
                <span>
                  {!configured ? (
                    <>
                      Add <code>MONGODB_URI</code> (and optionally <code>MONGODB_DB=aiclub_telemetry</code>) to{' '}
                      <code>.env.local</code> and your hosting environment, then restart the server.
                    </>
                  ) : (
                    errorMsg || 'Verify your MONGODB_URI connection string and network access list.'
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Summary KPI cards */}
          <div className="admin-telemetry-stats">
            <div className="admin-telemetry-stat">
              <span className="admin-telemetry-stat-label">
                <span className="admin-telemetry-online-dot" />
                Online Now
              </span>
              <strong>{summary.activeNow}</strong>
              <small>Active 30s pulse</small>
            </div>
            <div className="admin-telemetry-stat">
              <span className="admin-telemetry-stat-label">
                <LogIn size={13} />
                Total Sessions
              </span>
              <strong>{summary.totalSessions}</strong>
              <small>Tracked logins</small>
            </div>
            <div className="admin-telemetry-stat">
              <span className="admin-telemetry-stat-label">
                <Activity size={13} />
                Activity Logs
              </span>
              <strong>{summary.totalLogs}</strong>
              <small>JSON time &amp; page events</small>
            </div>
            <div className="admin-telemetry-stat">
              <span className="admin-telemetry-stat-label">
                <Globe size={13} />
                Unique IPs
              </span>
              <strong>{summary.uniqueIps}</strong>
              <small>Distinct addresses</small>
            </div>
            <div className="admin-telemetry-stat">
              <span className="admin-telemetry-stat-label">
                <ShieldAlert size={13} />
                Failed Logins
              </span>
              <strong>{summary.failedLogins}</strong>
              <small>Blocked attempts</small>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="admin-telemetry-tabs-row">
            <div className="admin-reg-tabs" role="tablist" aria-label="Telemetry views">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'sessions'}
                className={`admin-reg-tab ${view === 'sessions' ? 'active' : ''}`}
                onClick={() => setView('sessions')}
              >
                <Users size={14} />
                Sessions ({sessions.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'logs'}
                className={`admin-reg-tab ${view === 'logs' ? 'active' : ''}`}
                onClick={() => setView('logs')}
              >
                <Clock size={14} />
                Activity Logs ({logs.length})
              </button>
            </div>

            {lastFetchedAt && (
              <span className="admin-telemetry-updated">
                Updated {formatRelative(lastFetchedAt)}
              </span>
            )}
          </div>

          {/* Toolbar */}
          <div className="admin-telemetry-toolbar">
            <label className="admin-search admin-telemetry-search">
              <Search size={14} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search IP, email, page, action, or session ID..."
              />
              {query && (
                <button
                  type="button"
                  className="admin-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <div className="admin-telemetry-chips" role="group" aria-label="Telemetry filters">
              {(view === 'sessions' ? SESSION_STATUS_CHIPS : LOG_TYPE_CHIPS).map(([key, label]) => {
                const active =
                  view === 'sessions' ? statusFilter === key : typeFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`admin-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      view === 'sessions' ? setStatusFilter(key) : setTypeFilter(key)
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {sessionFilter && (
            <div className="admin-telemetry-session-filter">
              <span>
                Filtered to session: <code>{sessionFilter}</code>
              </span>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setSessionFilter('')}
              >
                <X size={12} /> Clear session filter
              </button>
            </div>
          )}

          {/* Sessions View */}
          {view === 'sessions' ? (
            <div className="admin-telemetry-table-wrap">
              {loading && sessions.length === 0 ? (
                <div className="admin-empty-list">Loading sessions from MongoDB...</div>
              ) : sessions.length === 0 ? (
                <div className="admin-empty-list">
                  {configured
                    ? 'No sessions match the current filters yet.'
                    : 'Connect MongoDB to start recording login/logout sessions.'}
                </div>
              ) : (
                <table className="admin-telemetry-table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>User</th>
                      <th>IP &amp; Device</th>
                      <th>Logged In</th>
                      <th>Logged Out</th>
                      <th>Duration</th>
                      <th>Pages Used</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.sessionId || s.id}>
                        <td>
                          <span className={`admin-telemetry-badge status-${s.status}`}>
                            {s.status === 'active'
                              ? 'ONLINE'
                              : s.status === 'expired'
                                ? 'TIMED OUT'
                                : 'LOGGED OUT'}
                          </span>
                          {s.status === 'active' && (
                            <small className="admin-telemetry-sub">
                              pulse {formatRelative(s.lastPulseAt)}
                            </small>
                          )}
                        </td>
                        <td>
                          <strong className="admin-telemetry-email">{s.email || 'Unknown'}</strong>
                          <small className="admin-telemetry-sub">{s.role || 'viewer'}</small>
                        </td>
                        <td>
                          <code className="admin-telemetry-ip">{s.ip}</code>
                          <small className="admin-telemetry-sub" title={s.userAgent}>
                            {formatUserAgentShort(s.userAgent)}
                          </small>
                        </td>
                        <td>
                          <span>{formatDateTime(s.loginAt)}</span>
                          <small className="admin-telemetry-sub">{formatRelative(s.loginAt)}</small>
                        </td>
                        <td>
                          {s.status === 'active' ? (
                            <span className="admin-telemetry-active-txt">Active now</span>
                          ) : (
                            <>
                              <span>{formatDateTime(s.logoutAt)}</span>
                              <small className="admin-telemetry-sub">
                                {logoutReasonLabel(s.logoutReason)}
                              </small>
                            </>
                          )}
                        </td>
                        <td>
                          <span>{formatDuration(s.durationSeconds)}</span>
                          <small className="admin-telemetry-sub">
                            {s.actionCount || 0} {s.actionCount === 1 ? 'action' : 'actions'}
                          </small>
                        </td>
                        <td>
                          <code className="admin-telemetry-page">{s.currentPage || '/manali'}</code>
                          {Array.isArray(s.pages) && s.pages.length > 1 && (
                            <small className="admin-telemetry-sub">
                              {s.pages.length} page visits logged
                            </small>
                          )}
                        </td>
                        <td>
                          <div className="admin-telemetry-row-actions">
                            <button
                              type="button"
                              className="admin-secondary-button"
                              onClick={() => {
                                setSessionFilter(s.sessionId);
                                setView('logs');
                              }}
                              title="Show logs for this session"
                            >
                              Logs
                            </button>
                            <button
                              type="button"
                              className="admin-secondary-button"
                              onClick={() =>
                                setInspectItem({
                                  title: `Session · ${s.email || s.sessionId}`,
                                  data: {
                                    sessionId: s.sessionId,
                                    email: s.email,
                                    role: s.role,
                                    ip: s.ip,
                                    userAgent: s.userAgent,
                                    status: s.status,
                                    loginAt: s.loginAt,
                                    logoutAt: s.logoutAt,
                                    logoutReason: s.logoutReason,
                                    lastPulseAt: s.lastPulseAt,
                                    durationSeconds: s.durationSeconds,
                                    currentPage: s.currentPage,
                                    pages: s.pages,
                                    actionCount: s.actionCount,
                                  },
                                })
                              }
                              title="Inspect stored JSON"
                            >
                              <Braces size={12} /> JSON
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            /* Activity Logs View */
            <div className="admin-telemetry-table-wrap">
              {loading && logs.length === 0 ? (
                <div className="admin-empty-list">Loading activity logs from MongoDB...</div>
              ) : logs.length === 0 ? (
                <div className="admin-empty-list">
                  {configured
                    ? 'No activity logs match the current filters yet.'
                    : 'Connect MongoDB to start recording admin activity logs.'}
                </div>
              ) : (
                <table className="admin-telemetry-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Event</th>
                      <th>User</th>
                      <th>IP Address</th>
                      <th>Page Used</th>
                      <th>What They Did</th>
                      <th>JSON</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <span>{formatDateTime(entry.time)}</span>
                          <small className="admin-telemetry-sub">{formatRelative(entry.time)}</small>
                        </td>
                        <td>
                          <span className={`admin-telemetry-badge type-${entry.eventType}`}>
                            {eventBadgeLabel(entry.eventType)}
                          </span>
                        </td>
                        <td>
                          <strong className="admin-telemetry-email">
                            {entry.email || '(anonymous)'}
                          </strong>
                          <small className="admin-telemetry-sub">{entry.role || 'viewer'}</small>
                        </td>
                        <td>
                          <code className="admin-telemetry-ip">{entry.ip}</code>
                        </td>
                        <td>
                          <code className="admin-telemetry-page">{entry.page || '/manali'}</code>
                        </td>
                        <td className="admin-telemetry-action-cell">
                          <span>{entry.action}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-secondary-button"
                            onClick={() =>
                              setInspectItem({
                                title: `Log · ${eventBadgeLabel(entry.eventType)}`,
                                data: {
                                  time: entry.time,
                                  page: entry.page,
                                  eventType: entry.eventType,
                                  email: entry.email,
                                  role: entry.role,
                                  ip: entry.ip,
                                  userAgent: entry.userAgent,
                                  sessionId: entry.sessionId,
                                  section: entry.section,
                                  action: entry.action,
                                  details: entry.details,
                                },
                              })
                            }
                            title="Inspect stored JSON payload"
                          >
                            <Braces size={12} /> JSON
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* JSON Inspector Modal */}
      {inspectItem && (
        <div
          className="admin-modal-backdrop"
          onClick={() => setInspectItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Inspect telemetry JSON"
        >
          <div
            className="admin-delete-modal admin-telemetry-json-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-telemetry-json-head">
              <div>
                <small>MONGODB JSON DOCUMENT</small>
                <h3>{inspectItem.title}</h3>
              </div>
              <div className="admin-telemetry-json-actions">
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => copyJson(inspectItem.data)}
                >
                  <Copy size={13} /> Copy JSON
                </button>
                <button
                  type="button"
                  className="admin-icon-button"
                  onClick={() => setInspectItem(null)}
                  aria-label="Close JSON inspector"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <pre className="admin-telemetry-json-pre">
              {JSON.stringify(inspectItem.data, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
