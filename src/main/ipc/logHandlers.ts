import { app, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { isIPv4 } from 'node:net';
import { requestToken } from '../backup/broadcasterApi';
import { getCredentialManager } from '../credentialManager';

const LOG_FILE_PREFIX = '45drives-storage-wizard-';

// Broadcaster tokens for reading server logs, per server, in memory only. Never written to disk.
const serverLogTokens = new Map<string, string>();

interface ParsedLogEntry {
  id: string;
  timestamp: string;
  level: string;
  event: string;
  summary: string;
  details?: string;
  source?: string;
  data?: Record<string, any>;
}

function normalizeLevel(raw: string | undefined): string {
  const l = (raw || '').toLowerCase();
  if (l === 'err' || l === 'error' || l === 'crit' || l === 'critical' || l === 'fatal') return 'error';
  if (l === 'warn' || l === 'warning') return 'warn';
  if (l === 'debug' || l === 'trace') return 'debug';
  return 'info';
}

function parseTextLogLine(line: string, index: number, source: string): ParsedLogEntry | null {
  if (!line || !line.trim()) return null;
  const trimmed = line.trim();

  // Backup script banner: ===== [timestamp] message =====
  const bannerMatch = trimmed.match(
    /^=+\s*\[(\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}[^\]]*)\]\s*(.*?)\s*=*$/,
  );
  if (bannerMatch) {
    const msg = bannerMatch[2];
    const isFailure = /fail|error/i.test(msg);
    const isComplete = /complet|finish/i.test(msg);
    return {
      id: `${source}-${index}`,
      timestamp: bannerMatch[1],
      level: isFailure ? 'error' : 'info',
      event: isFailure ? 'Backup Failed' : isComplete ? 'Backup Completed' : 'Backup Started',
      summary: msg,
      source,
    };
  }

  // Backup script tagged lines: [SUCCESS], [INFO], [ERROR], [WARN], [CLEANUP]
  const tagMatch = trimmed.match(/^\[(SUCCESS|INFO|ERROR|WARN|CLEANUP)\]\s*(.*)/);
  if (tagMatch) {
    const tag = tagMatch[1];
    const msg = tagMatch[2];
    const level = tag === 'SUCCESS' ? 'info'
               : tag === 'ERROR' ? 'error'
               : tag === 'WARN' ? 'warn'
               : tag === 'CLEANUP' ? 'debug'
               : 'info';
    // Derive a short event from the message (first meaningful phrase)
    const event = msg.replace(/[:.].*/, '').trim() || tag;
    return {
      id: `${source}-${index}`,
      timestamp: '',
      level,
      event,
      summary: msg.slice(0, 200),
      details: msg.length > 200 ? msg : undefined,
      source,
    };
  }

  // Standard bracket format: [timestamp][LEVEL] message
  const bracketMatch = trimmed.match(
    /^\[(\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}[^\]]*)\]\s*\[(\w+)\]\s*(.*)/,
  );
  if (bracketMatch) {
    return {
      id: `${source}-${index}`,
      timestamp: bracketMatch[1],
      level: normalizeLevel(bracketMatch[2]),
      event: bracketMatch[3].replace(/[:.].*/, '').trim() || bracketMatch[2],
      summary: bracketMatch[3].slice(0, 200),
      details: bracketMatch[3].length > 200 ? bracketMatch[3] : undefined,
      source,
    };
  }

  // ISO timestamp format: timestamp LEVEL: message
  const isoMatch = trimmed.match(
    /^(\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}[^\s]*)\s+(\w+)[:\s]\s*(.*)/,
  );
  if (isoMatch) {
    return {
      id: `${source}-${index}`,
      timestamp: isoMatch[1],
      level: normalizeLevel(isoMatch[2]),
      event: isoMatch[3].replace(/[:.].*/, '').trim() || isoMatch[2],
      summary: isoMatch[3].slice(0, 200),
      details: isoMatch[3].length > 200 ? isoMatch[3] : undefined,
      source,
    };
  }

  return {
    id: `${source}-${index}`,
    timestamp: '',
    level: 'info',
    event: trimmed.replace(/[:.].*/, '').trim().slice(0, 60) || source,
    summary: trimmed.slice(0, 200),
    details: trimmed.length > 200 ? trimmed : undefined,
    source,
  };
}

function getLogDir(): string {
  return path.join(app.getPath('userData'), 'logs');
}

/** List available NDJSON log files, returning dates sorted newest-first */
function listLogDates(): { date: string; file: string }[] {
  const logDir = getLogDir();
  if (!fs.existsSync(logDir)) return [];

  return fs.readdirSync(logDir)
    .filter(f =>
      f.startsWith(LOG_FILE_PREFIX) &&
      f.endsWith('.json') &&
      !f.endsWith('.gz'),
    )
    .map(f => {
      const match = f.match(/(\d{4}-\d{2}-\d{2})\.json$/);
      return match ? { date: match[1], file: f } : null;
    })
    .filter((x): x is { date: string; file: string } => x !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Normalize a Winston NDJSON entry. When `message` is an object
 * (e.g. `jsonLogger.info({ event: '...', tasks })`) Winston stores
 * the entire arg as `{ message: { event, tasks } }`. Flatten it so
 * downstream helpers always see top-level `event`, `message` (string), etc.
 */
function normalizeEntry(raw: Record<string, any>): Record<string, any> {
  if (raw.message && typeof raw.message === 'object' && !Array.isArray(raw.message)) {
    // Spread the nested message fields to top-level; keep originals for `data`.
    const { message: inner, ...rest } = raw;
    return { ...rest, ...inner, _raw: raw };
  }
  return raw;
}

/** Try to extract a short event name from a log entry */
function extractEvent(obj: Record<string, any>): string {
  // Direct event field (works after normalizeEntry flattening)
  if (obj.event && typeof obj.event === 'string') return obj.event;
  // Message might be JSON-serialized with an event field
  if (typeof obj.message === 'string' && obj.message.startsWith('{')) {
    try {
      const inner = JSON.parse(obj.message);
      if (inner.event) return inner.event;
    } catch { /* not JSON */ }
  }
  // Derive short event from message (first phrase before colon/period)
  if (typeof obj.message === 'string') {
    const short = obj.message.replace(/[:.].*/, '').trim().slice(0, 60);
    if (short) return short;
  }
  return '';
}

/** Build a human-readable summary from a log entry */
function extractSummary(obj: Record<string, any>): string {
  // If there's a direct event field, build summary from the structured data
  if (obj.event && typeof obj.event === 'string') {
    const parts: string[] = [];

    // Prefer an explicit human-readable message when the emitter provided one;
    // the raw event name still shows in the Event column.
    const friendly = typeof obj.message === 'string' ? obj.message.trim() : '';
    if (friendly && friendly !== obj.event) parts.push(friendly);
    else parts.push(obj.event);

    // Identity / tracking
    if (obj.taskUuid) parts.push(`uuid=${obj.taskUuid}`);
    else if (obj.uuid) parts.push(`uuid=${obj.uuid}`);
    if (obj.operationId) parts.push(`op=${obj.operationId.slice(0, 8)}`);

    // Server / host
    if (obj.serverIp) parts.push(`server=${obj.serverIp}`);
    if (obj.host) parts.push(`host=${obj.host}`);
    if (obj.remoteHost) parts.push(`remote=${obj.remoteHost}`);

    // Paths & sources
    if (obj.source && obj.source !== obj.event) parts.push(`source=${obj.source}`);
    if (obj.remote) parts.push(`remote=${obj.remote}`);
    if (obj.sourcePath) parts.push(`from=${obj.sourcePath}`);
    if (obj.destPath) parts.push(`to=${obj.destPath}`);
    if (obj.remotePath) parts.push(`path=${obj.remotePath}`);
    if (obj.serverPath) parts.push(`path=${obj.serverPath}`);
    if (obj.dirPath) parts.push(`dir=${obj.dirPath}`);
    if (obj.target) parts.push(`target=${obj.target}`);

    // ZFS / snapshots
    if (obj.dataset) parts.push(`dataset=${obj.dataset}`);
    if (obj.datasetName) parts.push(`dataset=${obj.datasetName}`);
    if (obj.snapName) parts.push(`snap=${obj.snapName}`);
    if (obj.mountpoint) parts.push(`mountpoint=${obj.mountpoint}`);

    // Shares
    if (obj.share) parts.push(`share=${obj.share}`);

    // Counts & results
    if (obj.fileCount != null) parts.push(`files=${obj.fileCount}`);
    if (obj.count != null) parts.push(`count=${obj.count}`);
    if (obj.tasks && Array.isArray(obj.tasks)) parts.push(`(${obj.tasks.length} task(s))`);
    if (obj.result === true || obj.success === true) parts.push('→ OK');
    if (obj.result === false || obj.success === false) parts.push('→ FAILED');
    if (obj.error && !friendly) parts.push(`error=${String(obj.error).slice(0, 100)}`);

    return parts.join(' ');
  }
  // Plain message
  const msg = obj.message || '';
  const text = typeof msg === 'string' ? msg : String(msg);
  return humanize(text).slice(0, 200);
}

/** Messages to filter out of client log display */
const CLIENT_LOG_SKIP_PATTERNS = [
  /^\[webview:/i,
  /^ZFS Notification DBus/i,
  // Electron internals that only ever appear as a side effect of a failure
  // already reported elsewhere (e.g. a webview that couldn't load).
  /GUEST_VIEW_MANAGER_CALL/i,
  /Script failed to execute, this normally means an error was thrown/i,
  /Unexpected error while loading URL/i,
  /electron: Failed to load URL/i,
];

function shouldSkipClientEntry(msg: string): boolean {
  return CLIENT_LOG_SKIP_PATTERNS.some(rx => rx.test(msg));
}

/**
 * Rewrite raw technical failures into wording a non-technical user can act on.
 * Applied at display time only — the original line stays in the log file.
 */
const HUMANIZE_RULES: { match: RegExp; rewrite: (m: RegExpMatchArray) => string }[] = [
  {
    match: /(?:ERR_ADDRESS_UNREACHABLE|EHOSTUNREACH|ENETUNREACH|EHOSTDOWN)\b[^\n]*?((?:\d{1,3}\.){3}\d{1,3})?/i,
    rewrite: (m) => `Couldn't reach ${m[1] || 'the server'} — it may be restarting, powered off, or off the network.`,
  },
  {
    match: /(?:ERR_CONNECTION_REFUSED|ECONNREFUSED)\b[^\n]*?((?:\d{1,3}\.){3}\d{1,3})?/i,
    rewrite: (m) => `${m[1] || 'The server'} refused the connection — the service may still be starting up.`,
  },
  {
    match: /(?:ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT|ETIMEDOUT)\b[^\n]*?((?:\d{1,3}\.){3}\d{1,3})?/i,
    rewrite: (m) => `${m[1] || 'The server'} took too long to respond.`,
  },
  {
    match: /(?:ERR_NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|getaddrinfo)\b[^\n]*?([\w.-]+)?/i,
    rewrite: (m) => `Couldn't look up the address for ${m[1] || 'the server'}.`,
  },
  {
    match: /(?:ERR_INTERNET_DISCONNECTED|ENETDOWN)\b/i,
    rewrite: () => 'This computer appears to be offline.',
  },
  {
    match: /(?:ERR_CONNECTION_RESET|ECONNRESET|EPIPE)\b[^\n]*?((?:\d{1,3}\.){3}\d{1,3})?/i,
    rewrite: (m) => `The connection to ${m[1] || 'the server'} was interrupted.`,
  },
  {
    match: /All configured authentication methods failed/i,
    rewrite: () => 'Sign-in was rejected — check the username and password for this server.',
  },
];

function humanize(text: string): string {
  if (!text) return text;
  for (const rule of HUMANIZE_RULES) {
    const m = text.match(rule.match);
    if (m) return rule.rewrite(m);
  }
  return text;
}

/** Read entries from a single NDJSON log file */
function readLogFile(filePath: string, limit: number): ParsedLogEntry[] {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(l => l.trim());
  const entries: ParsedLogEntry[] = [];
  const fileName = path.basename(filePath);

  for (let i = 0; i < lines.length && entries.length < limit; i++) {
    try {
      const raw = JSON.parse(lines[i]);
      const obj = normalizeEntry(raw);
      const msg = typeof obj.message === 'string' ? obj.message : '';

      // Filter out noisy entries
      if (shouldSkipClientEntry(msg)) continue;

      const event = extractEvent(obj);
      const summary = extractSummary(obj);

      entries.push({
        id: `${fileName}-${i}`,
        timestamp: obj.timestamp || '',
        level: normalizeLevel(obj.level),
        event,
        summary,
        details: obj.stack || obj.error || undefined,
        data: raw,
        source: fileName,
      });
    } catch {
      // skip malformed lines
    }
  }
  return entries;
}

const BACKUP_EVENTS_FILE = '45drives_backup_events.json';

/** Read backup event entries from the NDJSON backup events log, optionally filtered by date */
function readBackupEvents(logDir: string, date: string | undefined, limit: number): ParsedLogEntry[] {
  const filePath = path.join(logDir, BACKUP_EVENTS_FILE);
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(l => l.trim());
  const entries: ParsedLogEntry[] = [];

  for (let i = 0; i < lines.length && entries.length < limit; i++) {
    try {
      const obj = JSON.parse(lines[i]);
      const ts = obj.timestamp || '';

      // If filtering by date, only include entries from that day
      if (date && ts && !ts.startsWith(date)) continue;

      const event = obj.event || 'backup_event';
      const status = obj.status || '';
      const level = (event === 'backup_fail' || status === 'fail') ? 'error'
                  : (event === 'backup_end' || status === 'success') ? 'info'
                  : 'info';

      const parts = [event];
      if (obj.uuid) parts.push(`uuid=${obj.uuid}`);
      if (obj.host) parts.push(`host=${obj.host}`);
      if (obj.share) parts.push(`share=${obj.share}`);
      const summary = parts.join(' ');

      entries.push({
        id: `backup-event-${i}`,
        timestamp: ts,
        level,
        event,
        summary,
        details: obj.error || obj.stderr || undefined,
        data: obj,
        source: BACKUP_EVENTS_FILE,
      });
    } catch {
      // skip malformed lines
    }
  }
  return entries;
}

/**
 * Register IPC handlers for reading log files.
 *
 * Handlers:
 *   'logs:list-client-files' — list available log dates for client dropdown
 *   'logs:read-client'       — read client log entries (optionally for a specific date)
 *   'logs:read-server'       — fetch server logs from broadcaster API
 *   'logs:read-backup-task'  — read per-task backup log file
 */
export function registerLogHandlers(
  assertMainWindowSender: (event: Electron.IpcMainInvokeEvent) => void,
) {
  // ── List available client log dates ─────────────────────────────
  ipcMain.handle(
    'logs:list-client-files',
    async (event) => {
      assertMainWindowSender(event);
      const dates = listLogDates();
      return { ok: true, dates, logDir: getLogDir() };
    },
  );

  // ── Client logs ────────────────────────────────────────────────────
  ipcMain.handle(
    'logs:read-client',
    async (event, opts?: { date?: string; limit?: number }) => {
      assertMainWindowSender(event);

      const limit = Math.min(Math.max(opts?.limit ?? 2000, 1), 10000);
      const logDir = getLogDir();

      try {
        if (!fs.existsSync(logDir)) {
          return { ok: true, entries: [], file: '', logDir, message: 'Log directory does not exist yet.' };
        }

        const available = listLogDates();
        if (available.length === 0) {
          return { ok: true, entries: [], file: '', logDir, message: 'No log files found.' };
        }

        // If a date is specified, use that file; otherwise use the most recent
        let targetFile: string;
        let targetDate: string;
        if (opts?.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
          const match = available.find(a => a.date === opts.date);
          if (!match) {
            return { ok: true, entries: [], file: '', logDir, message: `No log file for date ${opts.date}.` };
          }
          targetFile = match.file;
          targetDate = match.date;
        } else {
          targetFile = available[0].file;
          targetDate = available[0].date;
        }

        const filePath = path.join(logDir, targetFile);
        const entries = readLogFile(filePath, limit);

        // Also include backup event entries for the selected date
        const backupEntries = readBackupEvents(logDir, targetDate, limit);
        entries.push(...backupEntries);

        // Sort newest first
        entries.sort((a, b) => {
          const ta = new Date(a.timestamp).getTime() || 0;
          const tb = new Date(b.timestamp).getTime() || 0;
          return tb - ta;
        });

        return {
          ok: true,
          entries: entries.slice(0, limit),
          file: targetFile,
          date: targetDate,
          logDir,
        };
      } catch (e: any) {
        return { ok: false, error: e?.message || String(e), entries: [], file: '', logDir };
      }
    },
  );

  // ── Server logs (fetched from broadcaster API via main process) ───
  ipcMain.handle(
    'logs:read-server',
    async (
      event,
      opts?: { ip?: string; source?: string; limit?: number; username?: string; password?: string },
    ) => {
      assertMainWindowSender(event);

      const ip = opts?.ip;
      if (!ip) {
        return { ok: false, error: 'No server IP provided', entries: [], files: [] };
      }

      const source = opts?.source || 'all';
      const limit = Math.min(Math.max(opts?.limit ?? 500, 1), 5000);

      try {
        const url = `http://${ip}:9095/logs?source=${encodeURIComponent(source)}&limit=${limit}`;
        const readLogs = () => {
          const token = serverLogTokens.get(ip);
          return fetch(url, {
            method: 'GET',
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
        };

        // Older broadcasters answer without authentication. Never send a saved login unless challenged.
        const explicit = opts?.username && opts.password ? { username: opts.username, password: opts.password } : null;
        let resp = explicit ? null : await readLogs();
        let credentials = explicit;
        if (resp && (resp.status === 401 || resp.status === 403)) {
          serverLogTokens.delete(ip);
          if (isIPv4(ip)) credentials = getCredentialManager().getLoginCredentials(ip);
        }
        if (credentials?.username && credentials.password) {
          const login = await requestToken(ip, credentials.username, credentials.password, 'staff');
          if (!login.token) {
            if (login.updateRequired) return { ok: false, entries: [], files: [], error: login.updateRequired };
            if (login.error) return { ok: false, entries: [], files: [], error: login.error };
            return {
              ok: false, needsLogin: true, entries: [], files: [],
              error: 'Sign-in failed. Check the username and password of an administrator account on the server.',
            };
          }
          serverLogTokens.set(ip, login.token);
          resp = await readLogs();
        }
        if (!resp) throw new Error('Server log request did not start.');

        if (resp.status === 401 || resp.status === 403) {
          serverLogTokens.delete(ip);
          return {
            ok: false, needsLogin: true, entries: [], files: [],
            error: resp.status === 401
              ? 'Sign in to the server to read its logs.'
              : 'Server logs need an administrator account on the server.',
          };
        }

        if (!resp.ok) {
          const body = await resp.text();
          let detail = resp.statusText;
          try {
            const payload = JSON.parse(body);
            const message = payload?.message || payload?.error;
            if (typeof message === 'string' && message.trim()) detail = message.slice(0, 500);
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
          }
          return {
            ok: false,
            error: `Server returned ${resp.status}: ${detail}`,
            entries: [],
            files: [],
          };
        }

        const data = await resp.json();
        if (!data?.ok) {
          return {
            ok: false,
            error: data?.error || 'Server returned an error',
            entries: [],
            files: data?.files || [],
          };
        }

        return {
          ok: true,
          entries: Array.isArray(data.entries) ? data.entries : [],
          files: Array.isArray(data.files) ? data.files : [],
        };
      } catch (e: any) {
        const msg =
          e?.name === 'AbortError' || e?.name === 'TimeoutError'
            ? 'Request timed out connecting to server'
            : e?.message || String(e);
        return { ok: false, error: msg, entries: [], files: [] };
      }
    },
  );

  // ── Backup task log (per-task .log file) ──────────────────────────
  ipcMain.handle(
    'logs:read-backup-task',
    async (event, opts?: { uuid?: string; limit?: number }) => {
      assertMainWindowSender(event);

      const uuid = opts?.uuid;
      if (!uuid || !/^[a-zA-Z0-9_-]+$/.test(uuid)) {
        return { ok: false, error: 'Invalid or missing task UUID', entries: [], file: '' };
      }

      const limit = Math.min(Math.max(opts?.limit ?? 500, 1), 5000);
      const logDir = getLogDir();

      try {
        if (!fs.existsSync(logDir)) {
          return { ok: true, entries: [], file: '', logDir, message: 'Log directory does not exist yet.' };
        }

        // Try both naming conventions
        const candidates = [
          `Houston_Backup_Task_${uuid}.log`,
          `backup_task_${uuid}.log`,
        ];

        let logFile: string | null = null;
        for (const name of candidates) {
          const full = path.join(logDir, name);
          if (fs.existsSync(full)) { logFile = full; break; }
        }

        if (!logFile) {
          return { ok: true, entries: [], file: '', logDir, message: 'No log file found for this task.' };
        }

        const content = fs.readFileSync(logFile, 'utf-8');
        const lines = content.split('\n').filter((l) => l.trim());
        const fileName = path.basename(logFile);

        const entries: ParsedLogEntry[] = [];
        for (let i = 0; i < lines.length && entries.length < limit; i++) {
          const parsed = parseTextLogLine(lines[i], i, fileName);
          if (parsed) entries.push(parsed);
        }

        // Propagate timestamps from banner lines to subsequent detail lines
        // so that detail entries sort together with their parent run.
        let currentTimestamp = '';
        for (const entry of entries) {
          if (entry.timestamp) {
            currentTimestamp = entry.timestamp;
          } else if (currentTimestamp) {
            entry.timestamp = currentTimestamp;
          }
        }

        // newest first
        entries.sort((a, b) => {
          const ta = new Date(a.timestamp).getTime() || 0;
          const tb = new Date(b.timestamp).getTime() || 0;
          return tb - ta;
        });

        return { ok: true, entries: entries.slice(0, limit), file: fileName, logDir };
      } catch (e: any) {
        return { ok: false, error: e?.message || String(e), entries: [], file: '' };
      }
    },
  );
}
