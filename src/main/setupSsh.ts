import path from "path"
import fs from "fs";
import { getAsset } from "./utils";
import { getAgentSocket, getKeyDir, ensureKeyPair } from "./crossPlatformSsh";
import { NodeSSH } from 'node-ssh';
import type { CipherAlgorithm } from 'ssh2';
import net from 'net';
import { loadSettings } from './settingsStore';
import { logEvent, errMsg, errDetail } from './logging';
import { describeConnectionError, failureLine } from '../shared/connectionErrors';
import { HOUSTON_PACKAGE_NAMES, isBelowMinimum } from '../shared/serverPackages';

// ── Long-running remote command watchdog ─────────────────────────────────────

/** No output for this long means the remote command is wedged (package manager
 *  lock, a prompt we can't answer, or a silently dropped TCP session). */
const REMOTE_IDLE_TIMEOUT_MS = 6 * 60_000;
/** Absolute ceiling, even if the remote keeps printing progress. */
const REMOTE_MAX_RUNTIME_MS = 60 * 60_000;
/** The dependency probe prints nothing until it finishes, so this is its total budget.
 *  The remote script bounds its own slow steps; this only catches a dead session. */
const DEP_CHECK_TIMEOUT_MS = 4 * 60_000;
/** Detect a half-open connection instead of blocking forever on a dead socket. */
export const SSH_KEEPALIVE = { keepaliveInterval: 15_000, keepaliveCountMax: 12 };

type ExecOptions = NonNullable<Parameters<NodeSSH['execCommand']>[1]>;

/**
 * `ssh.execCommand` never settles if the remote process hangs, which leaves the
 * setup UI spinning indefinitely. Abort on an output stall or a hard runtime cap
 * so the caller gets a real, actionable error.
 */
async function execWithWatchdog(
  ssh: NodeSSH,
  command: string,
  options: ExecOptions,
  ctx: { host: string; what: string; onNotice?: (line: string) => void; idleTimeoutMs?: number },
) {
  const idleMs = ctx.idleTimeoutMs ?? REMOTE_IDLE_TIMEOUT_MS;
  let settled = false;
  let idleTimer: NodeJS.Timeout | undefined;
  let hardTimer: NodeJS.Timeout | undefined;
  let rejectWatchdog: (err: Error) => void = () => { };

  const clearTimers = () => {
    if (idleTimer) clearTimeout(idleTimer);
    if (hardTimer) clearTimeout(hardTimer);
  };

  const abort = (reason: string) => {
    if (settled) return;
    settled = true;
    clearTimers();
    ctx.onNotice?.(`[ERROR] ${reason}`);
    logEvent('ssh:exec.timeout', { host: ctx.host, what: ctx.what, reason }, 'error');
    try { ssh.dispose(); } catch { /* socket is already gone */ }
    rejectWatchdog(new Error(reason));
  };

  const armIdle = () => {
    if (settled) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(
      () => abort(
        `${ctx.what} on ${ctx.host} stopped responding — no output for ` +
        `${Math.round(idleMs / 60_000)} minutes. This usually means the ` +
        `server's package manager is locked by another update, is waiting on a prompt, ` +
        `or lost its connection. Check for a running apt/dnf process on the server and try again.`,
      ),
      idleMs,
    );
  };

  const watchdog = new Promise<never>((_, reject) => { rejectWatchdog = reject; });

  hardTimer = setTimeout(
    () => abort(
      `${ctx.what} on ${ctx.host} exceeded ${Math.round(REMOTE_MAX_RUNTIME_MS / 60_000)} minutes and was cancelled.`,
    ),
    REMOTE_MAX_RUNTIME_MS,
  );
  armIdle();

  const wrapped: ExecOptions = {
    ...options,
    onStdout(chunk) { armIdle(); options.onStdout?.(chunk); },
    onStderr(chunk) { armIdle(); options.onStderr?.(chunk); },
  };

  try {
    const execPromise = ssh.execCommand(command, wrapped);
    // The losing side of the race would otherwise surface as an unhandled rejection.
    execPromise.catch(() => { /* reported through the race below or by the watchdog */ });
    const result = await Promise.race([execPromise, watchdog]);
    settled = true;
    return result;
  } finally {
    clearTimers();
  }
}

// ── Shared SSH auth types ────────────────────────────────────────────────────

export type SshAuthMethod = 'password' | 'key';

export interface SshAuth {
  username: string;
  /** Auth method — 'password' (default) or 'key' (user-supplied private key file) */
  method?: SshAuthMethod;
  /** Password for 'password' method, or used as fallback when key auth fails */
  password?: string;
  /** Absolute path to user-supplied private key file (for 'key' method) */
  privateKeyPath?: string;
  /** Optional passphrase for the private key */
  passphrase?: string;
}

/**
 * Build ssh2/node-ssh ConnectConfig for any auth scenario.
 * Supports: user-supplied key, app-managed key, SSH agent, password fallback.
 */
export function buildSshConnectOptions(host: string, auth: SshAuth): Record<string, any> {
  const settings = loadSettings();
  const timeout = settings.sshTimeoutMs;

  const base: Record<string, any> = {
    host,
    username: auth.username,
    readyTimeout: timeout,
  };

  // Fast cipher preference
  if (settings.sshFastCiphers) {
    base.algorithms = {
      cipher: ['aes128-gcm@openssh.com', 'aes256-gcm@openssh.com', 'aes128-ctr', 'aes256-ctr'] as CipherAlgorithm[],
    };
  }

  if (auth.method === 'key' && auth.privateKeyPath) {
    // User-supplied private key
    base.privateKey = fs.readFileSync(auth.privateKeyPath, 'utf-8');
    if (auth.passphrase) base.passphrase = auth.passphrase;
    return base;
  }

  // Default: password mode
  if (auth.password) {
    base.password = auth.password;
    base.tryKeyboard = true;
    base.onKeyboardInteractive = (_name: any, _instr: any, _lang: any, prompts: any[], finish: (responses: string[]) => void) => {
      finish(prompts.map(() => auth.password!));
    };
  }

  return base;
}

/**
 * Connect with full fallback chain: agent → app key → user-supplied key/password.
 * Use this for operations that happen after initial setup (key already deployed).
 */
export async function connectWithFallback(host: string, auth: SshAuth): Promise<NodeSSH> {
  const ssh = new NodeSSH();
  const keyDir = getKeyDir();
  const appKeyPath = path.join(keyDir, 'id_rsa');
  const appPubPath = `${appKeyPath}.pub`;
  await ensureKeyPair(appKeyPath, appPubPath);

  const settings = loadSettings();
  const timeout = settings.sshTimeoutMs;
  const algos = settings.sshFastCiphers
    ? { cipher: ['aes128-gcm@openssh.com', 'aes256-gcm@openssh.com', 'aes128-ctr', 'aes256-ctr'] as CipherAlgorithm[] }
    : undefined;

  const agentSock = getAgentSocket();
  const startedAt = Date.now();
  const attempts: string[] = [];

  logEvent('ssh:connect', { host, username: auth.username, method: auth.method }, 'debug');

  // Tier 1: SSH agent
  if (agentSock) {
    try {
      await ssh.connect({
        host, username: auth.username, agent: agentSock,
        readyTimeout: timeout, ...(algos && { algorithms: algos }),
      });
      logEvent('ssh:connect.done', { host, username: auth.username, tier: 'agent', durationMs: Date.now() - startedAt });
      return ssh;
    } catch (err) { attempts.push(`agent: ${errMsg(err)}`); }
  }

  // Tier 2: App-managed key (id_rsa)
  if (fs.existsSync(appKeyPath)) {
    try {
      await ssh.connect({
        host, username: auth.username,
        privateKey: fs.readFileSync(appKeyPath, 'utf8'),
        readyTimeout: timeout, ...(algos && { algorithms: algos }),
      });
      logEvent('ssh:connect.done', { host, username: auth.username, tier: 'app-key', durationMs: Date.now() - startedAt });
      return ssh;
    } catch (err) { attempts.push(`app-key: ${errMsg(err)}`); }
  }

  // Tier 3: User-supplied key
  if (auth.method === 'key' && auth.privateKeyPath) {
    try {
      await ssh.connect({
        host, username: auth.username,
        privateKey: fs.readFileSync(auth.privateKeyPath, 'utf-8'),
        ...(auth.passphrase && { passphrase: auth.passphrase }),
        readyTimeout: timeout, ...(algos && { algorithms: algos }),
      });
      logEvent('ssh:connect.done', { host, username: auth.username, tier: 'user-key', durationMs: Date.now() - startedAt });
      return ssh;
    } catch (err) { attempts.push(`user-key: ${errMsg(err)}`); }
  }

  // Tier 4: Password
  if (auth.password) {
    try {
      await ssh.connect({
        host, username: auth.username,
        password: auth.password,
        tryKeyboard: true,
        onKeyboardInteractive(_n: any, _i: any, _l: any, prompts: any[], finish: (r: string[]) => void) {
          finish(prompts.map(() => auth.password!));
        },
        readyTimeout: timeout, ...(algos && { algorithms: algos }),
      });
      logEvent('ssh:connect.done', { host, username: auth.username, tier: 'password', durationMs: Date.now() - startedAt });
      return ssh;
    } catch (err) {
      attempts.push(`password: ${errMsg(err)}`);
      const failure = describeConnectionError(err, host);
      logEvent('ssh:connect.error', {
        host, username: auth.username, attempts,
        durationMs: Date.now() - startedAt,
        message: failureLine(failure),
        reason: failure.kind,
        transient: failure.transient,
        error: errMsg(err),
      }, failure.transient ? 'warn' : 'error');
      // Half-open sockets left by the failed tiers count against sshd's MaxStartups.
      try { ssh.dispose(); } catch { /* never connected */ }
      throw new Error(failureLine(failure));
    }
  }

  logEvent('ssh:connect.error', {
    host, username: auth.username, attempts,
    durationMs: Date.now() - startedAt,
    message: `No usable sign-in method for ${host}. Add a password or SSH key for this server and try again.`,
    reason: 'no-auth-method',
    transient: false,
    error: 'no valid auth method available',
  }, 'error');
  try { ssh.dispose(); } catch { /* never connected */ }
  throw new Error(
    `No usable sign-in method for ${host}. Add a password or SSH key for this server and try again.`,
  );
}

export function checkSSH(host: string, timeout = 3000): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    sock.setTimeout(timeout);
    sock.once('connect', () => { sock.destroy(); resolve(true) });
    sock.once('error', () => { sock.destroy(); logEvent('ssh:reachability', { host, reachable: false, reason: 'error' }, 'debug'); resolve(false) });
    sock.once('timeout', () => { sock.destroy(); logEvent('ssh:reachability', { host, reachable: false, reason: 'timeout', timeout }, 'debug'); resolve(false) });
    sock.connect(22, host);
  });
}

export async function verifySshCredentials(
  host: string,
  username: string,
  password: string,
  auth?: SshAuth,
): Promise<{ success: boolean; error?: string; isAdmin?: boolean }> {
  const ssh = new NodeSSH();
  const startedAt = Date.now();
  try {
    const connectOpts = auth
      ? buildSshConnectOptions(host, auth)
      : buildSshConnectOptions(host, { username, password, method: 'password' });
    await ssh.connect(connectOpts);

    // Membership in wheel/sudo does not prove sudoers actually grants anything, so
    // test the capability first and only fall back to group membership when sudo
    // declines because it would prompt (which an admin can still satisfy later).
    let isAdmin = false;
    try {
      const uidResult = await ssh.execCommand('id -u');
      if (uidResult.stdout.trim() === '0') {
        isAdmin = true;
      } else {
        const sudoResult = await ssh.execCommand('sudo -n true');
        if (sudoResult.code === 0) {
          isAdmin = true;
        } else {
          const groupsResult = await ssh.execCommand('id -Gn');
          const groups = groupsResult.stdout.trim().split(/\s+/);
          isAdmin = groups.includes('wheel') || groups.includes('sudo');
        }
      }
    } catch {
      // Fail closed: an account we could not evaluate is treated as unprivileged
      // rather than waved through into a setup that needs root.
      isAdmin = false;
    }

    return { success: true, isAdmin };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    // A bare readyTimeout says nothing about where it stalled, so probe the port:
    // TCP open means sshd is slow to present its banner (reverse DNS, GSSAPI),
    // TCP closed means the SYN is being dropped upstream.
    const tcpOpen = (err as { level?: string }).level === 'client-timeout'
      ? await checkSSH(host, 3000)
      : undefined;
    logEvent('ssh:verify-credentials.error', {
      host,
      username,
      ...errDetail(err),
      durationMs: Date.now() - startedAt,
      readyTimeoutMs: loadSettings().sshTimeoutMs,
      ...(tcpOpen !== undefined && { tcpPort22Open: tcpOpen }),
    }, 'warn');
    return { success: false, error: message };
  } finally {
    ssh.dispose();
  }
}

// Generates + uploads SSH key
export async function setupSshKey(
  host: string,
  username: string,
  password: string,
  auth?: SshAuth,
): Promise<void> {
  const connectOpts = auth
    ? buildSshConnectOptions(host, auth)
    : buildSshConnectOptions(host, { username, password, method: 'password' });
  const ssh = new NodeSSH();
  await ssh.connect(connectOpts);

  const keyDir = getKeyDir();
  await fs.promises.mkdir(keyDir, { recursive: true });

  const privateKeyPath = path.join(keyDir, "id_rsa");
  const publicKeyPath = `${privateKeyPath}.pub`;

  // This uses the crossPlatformSsh implementation, which already:
  // - Resolves ssh-keygen correctly on Windows vs macOS/Linux
  // - Checks PATH on non-Windows via `which`
  // - Throws a clear error if it's truly missing
  await ensureKeyPair(privateKeyPath, publicKeyPath);

  const publicKey = await fs.promises.readFile(publicKeyPath, "utf8");

  await ssh.execCommand(`
    mkdir -p ~/.ssh &&
    grep -qxF "${publicKey.trim()}" ~/.ssh/authorized_keys || echo "${publicKey.trim()}" >> ~/.ssh/authorized_keys &&
    chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys
  `);

  logEvent('ssh:key-deployed', { host, username, keyPath: publicKeyPath });

  ssh.dispose();
}

export { HOUSTON_PACKAGES, HOUSTON_PACKAGE_NAMES } from '../shared/serverPackages';

export interface RemoteDepCheck {
  /** Everything missing — base OS deps plus 45Drives packages. */
  missing: string[];
  /** Base OS deps only (cockpit / zfs / samba). Requires the full bootstrap. */
  baseMissing: string[];
  /** 45Drives packages only. Installable from the community repo alone. */
  houstonMissing: string[];
  /** 45Drives packages installed at an older version than the repo offers. */
  houstonOutdated: string[];
  /** 45Drives packages older than the minimum this client supports. */
  houstonBelowMinimum: string[];
  /** Installed version per 45Drives package, for packages that are present. */
  houstonVersions: Record<string, string>;
  /** Whether the 45Drives community repo is already configured. */
  repoConfigured: boolean;
}

export async function checkRemoteDeps(
  host: string,
  username: string,
  privateKeyPath: string,
): Promise<RemoteDepCheck> {
  const ssh = new NodeSSH();

  await ssh.connect({
    host,
    username,
    privateKey: fs.readFileSync(privateKeyPath, "utf8"),
    readyTimeout: loadSettings().sshTimeoutMs,
    ...SSH_KEEPALIVE,
  });

  const script = `
set -e
if [ -f /etc/os-release ]; then . /etc/os-release; fi
OS_LIKE="$ID_LIKE $ID"

base_missing=""
houston_missing=""
houston_outdated=""
repo=no

has_cmd() { command -v "$1" >/dev/null 2>&1; }

# The version comparison below is advisory, but dnf blocks forever on a lock held
# by PackageKit and apt retries a dead mirror for minutes, so every network- or
# lock-bound step gets a hard ceiling.
run_bounded() {
  if has_cmd timeout; then timeout 60 "$@"; else "$@"; fi
}

pkg_installed() {
  case "$OS_LIKE" in
    *rhel*|*fedora*|*centos*)
      rpm -q "$1" >/dev/null 2>&1
      ;;
    *debian*|*ubuntu*)
      # dpkg -s also succeeds for removed packages with residual config files.
      [ "$(dpkg-query -W -f='\${db:Status-Status}' "$1" 2>/dev/null)" = installed ]
      ;;
    *)
      return 0
      ;;
  esac
}

# Prints the installed version, or nothing if it cannot be determined.
pkg_version() {
  case "$OS_LIKE" in
    *rhel*|*fedora*|*centos*)
      rpm -q --qf '%{VERSION}-%{RELEASE}' "$1" 2>/dev/null
      ;;
    *debian*|*ubuntu*)
      dpkg-query -W -f='\${Version}' "$1" 2>/dev/null
      ;;
  esac
}

add_base() {
  if [ -z "$base_missing" ]; then base_missing="$1"; else base_missing="$base_missing $1"; fi
}
add_houston() {
  if [ -z "$houston_missing" ]; then houston_missing="$1"; else houston_missing="$houston_missing $1"; fi
}
add_outdated() {
  if [ -z "$houston_outdated" ]; then houston_outdated="$1"; else houston_outdated="$houston_outdated $1"; fi
}

# Cockpit bridge binary
if ! has_cmd cockpit-bridge; then
  add_base cockpit
fi

# ZFS: the zpool binary alone proves nothing. The module is built per-kernel, so
# after an un-rebooted kernel update the userland is present and every pool
# operation still fails. Check that a module exists for the running kernel —
# /sys and modinfo are both readable without root, unlike modprobe.
if ! has_cmd zpool; then
  add_base zfs
elif [ ! -e /sys/module/zfs/version ] && ! modinfo -n zfs >/dev/null 2>&1; then
  add_base zfs
fi

# Samba: smbd (Debian/Ubuntu) or samba (RHEL-ish)
if ! has_cmd smbd && ! has_cmd samba; then
  add_base samba
fi

# 45Drives community repo. A repofile saved from a 404/redirect body is worse
# than none at all, so only a parseable one counts as configured.
case "$OS_LIKE" in
  *rhel*|*fedora*|*centos*)
    if [ -f /etc/yum.repos.d/45drives-community.repo ] &&
       grep -q '^\\[' /etc/yum.repos.d/45drives-community.repo; then
      repo=yes
    fi
    ;;
  *debian*|*ubuntu*)
    for f in /etc/apt/sources.list.d/45drives-community*.list; do
      if [ -f "$f" ] && grep -qE '^(deb |deb-src |Types:)' "$f"; then repo=yes; fi
    done
    ;;
esac

# 45Drives packages
HOUSTON_PKGS="${HOUSTON_PACKAGE_NAMES.join(' ')}"
installed_pkgs=""
installed_versions=""
for p in $HOUSTON_PKGS; do
  if pkg_installed "$p"; then
    installed_pkgs="$installed_pkgs $p"
    installed_versions="$installed_versions $p=$(pkg_version "$p")"
  else
    add_houston "$p"
  fi
done

# Compare installed versions against the repo candidate. Advisory only — any
# failure here just leaves the outdated list empty.
if [ "$repo" = yes ] && [ -n "$installed_pkgs" ]; then
  case "$OS_LIKE" in
    *rhel*|*fedora*|*centos*)
      upgrades=""
      rc=0
      # --refresh: without it the candidate version comes from a possibly stale cache.
      # Scoped to the 45Drives repos so an unrelated broken or slow repo cannot
      # stall or fail the check. The glob is silently ignored when nothing matches.
      if has_cmd dnf; then
        upgrades="$(run_bounded dnf -q --refresh --disablerepo='*' --enablerepo='45drives*' check-update $installed_pkgs 2>/dev/null)" || rc=$?
      elif has_cmd yum; then
        run_bounded yum -q clean expire-cache >/dev/null 2>&1 || true
        upgrades="$(run_bounded yum -q --disablerepo='*' --enablerepo='45drives*' check-update $installed_pkgs 2>/dev/null)" || rc=$?
      fi
      if [ "$rc" = 100 ]; then
        for p in $installed_pkgs; do
          if printf '%s\\n' "$upgrades" | grep -q "^$p\\."; then
            add_outdated "$p"
          fi
        done
      fi
      ;;
    *debian*|*ubuntu*)
      # Always refresh, but only the 45Drives lists: a full apt-get update is slow
      # and dies on unrelated third-party repos, and any cache age cut-off hides
      # a build published since the last system update.
      for f in /etc/apt/sources.list.d/45drives-community*.list; do
        [ -f "$f" ] || continue
        run_bounded apt-get update -qq \\
          -o Dir::Etc::sourcelist="$f" \\
          -o Dir::Etc::sourceparts="-" \\
          -o APT::Get::List-Cleanup="0" \\
          -o Acquire::Retries="1" \\
          -o Acquire::http::Timeout="20" \\
          -o Acquire::https::Timeout="20" >/dev/null 2>&1 || true
      done
      for p in $installed_pkgs; do
        pol="$(apt-cache policy "$p" 2>/dev/null)" || pol=""
        inst="$(printf '%s\\n' "$pol" | awk '/Installed:/ { print $2; exit }')"
        cand="$(printf '%s\\n' "$pol" | awk '/Candidate:/ { print $2; exit }')"
        if [ -n "$inst" ] && [ -n "$cand" ] && [ "$inst" != '(none)' ] && [ "$cand" != '(none)' ]; then
          if dpkg --compare-versions "$inst" lt "$cand"; then
            add_outdated "$p"
          fi
        fi
      done
      ;;
  esac
fi

echo "__REPO__ $repo"
echo "__BASE__ $base_missing"
echo "__HOUSTON__ $houston_missing"
echo "__OUTDATED__ $houston_outdated"
echo "__VERSIONS__ $installed_versions"
`;

  const { stdout, stderr } = await execWithWatchdog(
    ssh,
    script,
    {},
    { host, what: 'Dependency check', idleTimeoutMs: DEP_CHECK_TIMEOUT_MS },
  );
  ssh.dispose();

  const out = (stdout || stderr).trim();
  const readLine = (tag: string): string | null => {
    const line = out.split('\n').map((l) => l.trim()).find((l) => l.startsWith(tag));
    return line ? line.slice(tag.length).trim() : null;
  };

  const repoLine = readLine('__REPO__');
  const baseLine = readLine('__BASE__');
  const houstonLine = readLine('__HOUSTON__');
  const outdatedLine = readLine('__OUTDATED__');
  const versionsLine = readLine('__VERSIONS__');

  if (repoLine === null || baseLine === null || houstonLine === null) {
    logEvent('ssh:check-remote-deps.error', { host, output: out }, 'error');
    throw new Error(`Unexpected dependency check output: ${out}`);
  }

  const baseMissing = baseLine ? baseLine.split(/\s+/) : [];
  const houstonMissing = houstonLine ? houstonLine.split(/\s+/) : [];
  const houstonOutdated = outdatedLine ? outdatedLine.split(/\s+/) : [];

  const houstonVersions: Record<string, string> = {};
  for (const entry of versionsLine ? versionsLine.split(/\s+/) : []) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    const version = entry.slice(eq + 1).trim();
    if (version) houstonVersions[entry.slice(0, eq)] = version;
  }

  // The gate is enforced in dev too. Set SKIP_SERVER_MIN_VERSION=1 (or run
  // `yarn dev --skip-min-version`) when testing against locally built server
  // modules whose versions are behind the released minimums.
  const houstonBelowMinimum = process.env.SKIP_SERVER_MIN_VERSION === '1'
    ? []
    : Object.keys(houstonVersions).filter((name) => isBelowMinimum(name, houstonVersions[name]));

  const result: RemoteDepCheck = {
    missing: [...baseMissing, ...houstonMissing],
    baseMissing,
    houstonMissing,
    houstonOutdated,
    houstonBelowMinimum,
    houstonVersions,
    repoConfigured: repoLine === 'yes',
  };

  logEvent(
    'ssh:check-remote-deps',
    { host, ...result },
    result.missing.length || result.houstonOutdated.length || result.houstonBelowMinimum.length
      ? 'warn'
      : 'info',
  );
  return result;
}

/**
 * Configure the 45Drives community repo (if needed) and install the given
 * packages. Lighter than the full bootstrap — used when the base OS deps are
 * already present and only 45Drives packages are missing.
 */
export async function ensureHoustonPackages(
  host: string,
  username: string,
  privateKeyPath: string,
  password: string,
  packages: readonly string[] = HOUSTON_PACKAGE_NAMES,
  onLine?: (line: string, stream: "stdout" | "stderr") => void,
): Promise<boolean> {
  if (packages.length === 0) return true;

  const ssh = new NodeSSH();
  await ssh.connect({
    host,
    username,
    privateKey: fs.readFileSync(privateKeyPath, "utf8"),
    readyTimeout: loadSettings().sshTimeoutMs,
    ...SSH_KEEPALIVE,
  });

  logEvent('ssh:ensure-houston-packages', { host, username, packages });

  const pkgList = packages.join(' ');
  const script = `
set -eo pipefail
export DEBIAN_FRONTEND=noninteractive
avail_mb="$(df -Pm / | awk 'NR==2 {print $4}')"
if [ -n "$avail_mb" ] && [ "$avail_mb" -lt 1024 ]; then
  echo "[ERROR] Only \${avail_mb}MB free on / — at least 1024MB is required to install the 45Drives packages."
  exit 1
fi
if [ -r /etc/os-release ]; then . /etc/os-release; else echo "[ERROR] /etc/os-release not found"; exit 1; fi
OS_LIKE="$ID_LIKE $ID"

# A held package-manager lock is the usual cause of a setup that appears frozen.
for lock in /var/lib/dpkg/lock-frontend /var/run/dnf.pid /var/run/yum.pid; do
  if [ -e "$lock" ] && command -v fuser >/dev/null 2>&1 && fuser "$lock" >/dev/null 2>&1; then
    echo "[WARN] Another package manager is running (holding $lock) — waiting for it to finish."
  fi
done

case "$OS_LIKE" in
  *rhel*|*fedora*|*centos*)
    if [ -f /etc/yum.repos.d/45drives-community.repo ] && ! grep -q '^\\[' /etc/yum.repos.d/45drives-community.repo; then
      echo "[WARN] Removing malformed 45Drives repo file."
      rm -f /etc/yum.repos.d/45drives-community.repo
    fi
    if [ ! -f /etc/yum.repos.d/45drives-community.repo ]; then
      echo "[INFO] Setting up 45Drives community repo..."
      if [ -f /etc/yum.repos.d/45drives.repo ]; then
        mkdir -p /opt/45drives/archives/repos
        mv /etc/yum.repos.d/45drives.repo "/opt/45drives/archives/repos/45drives-$(date +%Y-%m-%d).repo"
      fi
      tmp="$(mktemp)"
      if ! curl -fsSL https://repo.45drives.com/repofiles/rocky/45drives-community.repo -o "$tmp"; then
        rm -f "$tmp"
        echo "[ERROR] Could not download the 45Drives repo file."
        exit 1
      fi
      if ! grep -q '^\\[' "$tmp"; then
        rm -f "$tmp"
        echo "[ERROR] The 45Drives repo URL did not return a valid yum repo file."
        exit 1
      fi
      mv "$tmp" /etc/yum.repos.d/45drives-community.repo
      chmod 644 /etc/yum.repos.d/45drives-community.repo
      dnf clean all
    else
      echo "[INFO] 45Drives community repo already configured."
    fi
    echo "[INFO] Installing: ${pkgList}"
    # --refresh: an already-configured repo otherwise resolves against cached metadata,
    # so a newly published build looks like "nothing to do".
    dnf install -y --refresh ${pkgList}
    ;;
  *debian*|*ubuntu*)
    for f in /etc/apt/sources.list.d/45drives-community*.list; do
      if [ -f "$f" ] && ! grep -qE '^(deb |deb-src |Types:)' "$f"; then
        echo "[WARN] Removing malformed 45Drives repo file: $f"
        rm -f "$f"
      fi
    done
    if ! ls /etc/apt/sources.list.d/45drives-community*.list >/dev/null 2>&1; then
      echo "[INFO] Setting up 45Drives community repo..."
      if [ -z "$VERSION_CODENAME" ]; then
        echo "[ERROR] Could not determine the APT distro codename from /etc/os-release."
        exit 1
      fi
      apt-get update -y || true
      apt-get install -y -o DPkg::Lock::Timeout=600 ca-certificates gnupg curl wget
      wget -qO - https://repo.45drives.com/key/gpg.asc | gpg --pinentry-mode loopback --batch --yes --dearmor -o /usr/share/keyrings/45drives-archive-keyring.gpg
      # 45Drives ships a .list helper for the enterprise repo only, so build the community one here.
      repo_url="https://repo.45drives.com/community/$ID"
      if ! curl -fsI "$repo_url/dists/$VERSION_CODENAME/Release" >/dev/null; then
        echo "[ERROR] No 45Drives community repo published for $ID $VERSION_CODENAME."
        exit 1
      fi
      list="/etc/apt/sources.list.d/45drives-community-$VERSION_CODENAME.list"
      printf 'deb [arch=amd64 signed-by=/usr/share/keyrings/45drives-archive-keyring.gpg] %s %s main\\n' \\
        "$repo_url" "$VERSION_CODENAME" > "$list"
      chmod 644 "$list"
    else
      echo "[INFO] 45Drives community repo already configured."
    fi
    apt-get update -y
    echo "[INFO] Installing: ${pkgList}"
    apt-get install -y -o DPkg::Lock::Timeout=600 ${pkgList}
    ;;
  *)
    echo "[ERROR] Unsupported OS: ID=$ID ID_LIKE=$ID_LIKE"
    exit 1
    ;;
esac

systemctl restart cockpit.socket || true
echo "[INFO] 45Drives packages installed."
`;

  const scriptRemotePath = "/tmp/ensure-houston-packages.sh";
  await ssh.execCommand(`cat > ${scriptRemotePath}`, { stdin: script });

  const result = await execWithWatchdog(
    ssh,
    `sudo -S -p '' bash -c 'tr -d "\\r" < "${scriptRemotePath}" | bash'`,
    {
      cwd: "/tmp",
      stdin: password + "\n",
      execOptions: { pty: true },
      onStdout(chunk) {
        const line = chunk.toString().trim();
        if (!line || line === password) return;
        onLine?.(line, "stdout");
      },
      onStderr(chunk) {
        const text = chunk.toString().trim();
        if (!text || text === password) return;
        if (text.startsWith("[sudo] password for")) return;
        onLine?.(text, "stderr");
      },
    },
    { host, what: 'Package installation', onNotice: (l) => onLine?.(l, "stderr") },
  );

  await ssh.execCommand(`rm -f ${scriptRemotePath}`);
  ssh.dispose();

  if (typeof result.code === "number" && result.code !== 0) {
    logEvent('ssh:ensure-houston-packages.error', { host, packages, exitCode: result.code }, 'error');
    throw new Error(
      `Failed to install 45Drives packages on ${host} (exit code ${result.code}).`,
    );
  }

  logEvent('ssh:ensure-houston-packages.done', { host, packages });
  return true;
}

/**
 * Reboots a server the caller has already authenticated to. Used when the setup
 * script reports [REBOOT_NEEDED]: the reboot is driven from here, after all
 * remaining SSH work is done, rather than from the script itself, so it can
 * never race with the package installs that follow bootstrap.
 */
export async function rebootRemoteServer(
  host: string,
  username: string,
  privateKeyPath: string,
  password: string,
): Promise<void> {
  const ssh = new NodeSSH();
  try {
    await ssh.connect({
      host,
      username,
      privateKey: fs.readFileSync(privateKeyPath, "utf8"),
      readyTimeout: loadSettings().sshTimeoutMs,
      ...SSH_KEEPALIVE,
    });
    logEvent('ssh:reboot', { host, username });
    // Fire-and-forget: the connection drops as soon as the reboot takes hold.
    ssh
      .execCommand(`sudo -S -p '' sh -c 'sleep 1; systemctl reboot' >/dev/null 2>&1 &`, {
        stdin: password + "\n",
        execOptions: { pty: true },
      })
      .catch(() => { });
    await new Promise((r) => setTimeout(r, 2000));
  } catch (e: any) {
    // A dropped connection here means the reboot already started.
    logEvent('ssh:reboot.disconnected', { host, username, error: String(e?.message || e) });
  } finally {
    ssh.dispose();
  }
}



//  Upload and run install script
export async function runBootstrapScript(
  host: string,
  username: string,
  privateKeyPath: string,
  password: string,
  onLine?: (line: string, stream: "stdout" | "stderr") => void,
): Promise<boolean> {
  const ssh = new NodeSSH();
  const scriptLocalPath = await getAsset("static", "setup-super-simple.sh");
  const scriptRemotePath = "/tmp/setup-super-simple.sh";

  logEvent('ssh:bootstrap', { host, username, script: scriptRemotePath });

  await ssh.connect({
    host,
    username,
    privateKey: fs.readFileSync(privateKeyPath, "utf8"),
    readyTimeout: loadSettings().sshTimeoutMs,
    ...SSH_KEEPALIVE,
  });

  await ssh.putFile(scriptLocalPath, scriptRemotePath);

  let rebootRequired = false;

  const result = await execWithWatchdog(
    ssh,
    `sudo -S -p '' bash -c 'tr -d "\\r" < "${scriptRemotePath}" | bash'`,
    {
      cwd: "/tmp",
      stdin: password + "\n",
      execOptions: { pty: true },
      onStdout(chunk) {
        const line = chunk.toString().trim();
        if (!line) return;

        // hard stop: do NOT ever log or bubble the raw password
        if (line === password) return;

        console.info(`[bootstrap stdout ${host}] ${line}`);
        onLine?.(line, "stdout");
        if (line.includes("[REBOOT_NEEDED]")) rebootRequired = true;
      },
      onStderr(chunk) {
        const text = chunk.toString().trim();
        if (!text) return;

        // hide sudo’s password prompt from logs/UI
        if (text.startsWith("[sudo] password for")) return;

        // just in case some crazy sudo config echos the password to stderr:
        if (text === password) return;

        console.warn(`[bootstrap stderr ${host}] ${text}`);
        onLine?.(text, "stderr");
      },
    },
    { host, what: 'Server setup', onNotice: (l) => onLine?.(l, "stderr") },
  );

  ssh.dispose();

  if (typeof result.code === "number" && result.code !== 0) {
    logEvent('ssh:bootstrap.error', { host, username, exitCode: result.code }, 'error');
    throw new Error(
      `Bootstrap script exited with code ${result.code} (host ${host}). ` +
      `Full output is on the server at /var/log/45drives/bootstrap-super-simple-*.log.`
    );
  }

  logEvent('ssh:bootstrap.done', { host, username, rebootRequired });

  return rebootRequired;
}

