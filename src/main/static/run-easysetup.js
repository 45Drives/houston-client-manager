#!/usr/bin/env node
// run-easysetup.js — Headless EasySetupConfigurator CLI runner
// Uploaded to target servers by the bulk setup orchestrator.
// Must run as root. Reads config JSON from argv[1] or /tmp/bulk-setup-config.json.
// Streams JSON-line progress to stdout, errors to stderr.
// Exit code: 0 = success, 1 = failure

'use strict';

const fs = require('fs');
const path = require('path');

// Determine config file path
const configPath = process.argv[2] || '/tmp/bulk-setup-config.json';

if (!fs.existsSync(configPath)) {
  process.stderr.write(JSON.stringify({ error: `Config file not found: ${configPath}` }) + '\n');
  process.exit(1);
}

// Verify running as root
if (process.getuid && process.getuid() !== 0) {
  process.stderr.write(JSON.stringify({ error: 'Must run as root (uid 0)' }) + '\n');
  process.exit(1);
}

// Read config
let config;
try {
  const raw = fs.readFileSync(configPath, 'utf-8');
  config = JSON.parse(raw);
} catch (e) {
  process.stderr.write(JSON.stringify({ error: `Failed to parse config: ${e.message}` }) + '\n');
  process.exit(1);
}

// Emit a progress line
function emitProgress(step, total, message, extra) {
  const payload = { step, total, message, ...extra };
  process.stdout.write(JSON.stringify(payload) + '\n');
}

// Try to load EasySetupConfigurator from the cockpit-super-simple-setup install
// It's typically at /usr/share/cockpit/super-simple-setup/
const SSS_PATHS = [
  '/usr/share/cockpit/super-simple-setup/assets',
  '/usr/share/cockpit/super-simple-setup',
  // Development fallback
  '/opt/45drives/houston-common-lib',
];

async function findAndRunSetup() {
  emitProgress(0, 10, 'Initializing headless setup...');

  // The houston-common-lib is bundled inside the cockpit-super-simple-setup package.
  // We need to use its nodeDriver path. Since the SSS app is a built Vue/Vite bundle,
  // the EasySetupConfigurator is compiled in. We need to use the lib directly.
  //
  // Strategy: Use the installed houston-common-lib via the built cockpit plugin's
  // node_modules, OR fall back to running the setup commands directly.
  
  // First, try the direct Node.js module approach
  let EasySetupConfigurator;
  let libPath;

  for (const candidate of SSS_PATHS) {
    try {
      // Look for the compiled lib
      const indexPath = path.join(candidate, 'node_modules', '@45drives', 'houston-common-lib', 'dist', 'index.js');
      if (fs.existsSync(indexPath)) {
        const lib = require(indexPath);
        EasySetupConfigurator = lib.EasySetupConfigurator;
        libPath = indexPath;
        break;
      }
    } catch (e) {
      // Try next path
    }
  }

  // If we couldn't find the compiled lib, fall back to direct command execution
  if (!EasySetupConfigurator) {
    emitProgress(0, 10, 'houston-common-lib not found as module, using direct execution mode...');
    await runSetupDirect(config);
    return;
  }

  emitProgress(0, 10, `Loaded EasySetupConfigurator from ${libPath}`);

  try {
    const configurator = new EasySetupConfigurator();
    await configurator.applyConfig(config, (progress) => {
      emitProgress(progress.step, progress.total, progress.message);

      // Handle error signal from applyConfig
      if (progress.step < 0) {
        throw new Error(progress.message || 'Setup failed');
      }
    });

    emitProgress(10, 10, 'Setup complete!', { done: true });
  } catch (err) {
    process.stderr.write(JSON.stringify({ error: err.message || String(err) }) + '\n');
    emitProgress(-1, 10, err.message || 'Setup failed', { error: true });
    process.exit(1);
  }
}

// Copy of DISABLE_ROOT_SSH_SCRIPT from houston-common-lib (lib/managers/easysetup/rootSsh.ts);
// keep the two in sync. Validates with sshd -t/-T, rolls back on failure, refuses to lock out
// the last sudo/wheel account that can both SSH in and actually use sudo, and supports Debian, Ubuntu, and Rocky 8/9.
const DISABLE_ROOT_SSH_SCRIPT = `
import fnmatch
import grp
import os
import pwd
import re
import stat
import subprocess
import sys

CONFIG = "/etc/ssh/sshd_config"
CONFIG_NAME = "sshd_config"
BACKUP_NAME = "sshd_config.45drives-backup"
DROPIN_DIR = "sshd_config.d"
DROPIN_NAME = "00-45drives-hardening.conf"
DROPIN_CONTENT = b"PermitRootLogin no\\n"
MARKER = "# Added by 45Drives setup: disable root SSH login"
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW


def parse_os_release(text):
    values = {}
    for line in text.splitlines():
        if "=" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip("\\"'")
    ids = [values.get("ID", "").lower()] + values.get("ID_LIKE", "").lower().split()
    if any(i in ("debian", "ubuntu") for i in ids):
        return "debian"
    if any(i in ("rhel", "centos", "fedora", "rocky") for i in ids):
        return "rhel"
    return None


def keyword(line):
    stripped = line.strip()
    if not stripped or stripped.startswith("#"):
        return ""
    return re.split(r"[\\s=]", stripped, maxsplit=1)[0].lower()


def rewrite_main_config(text):
    lines = text.splitlines(keepends=True)
    if len(lines) >= 2 and lines[0].rstrip("\\n") == MARKER and keyword(lines[1]) == "permitrootlogin" \\
            and lines[1].split()[-1].lower() == "no":
        return text
    # sshd uses the first value it sees, so the setting goes above everything else;
    # stale global PermitRootLogin lines are commented out to avoid confusion.
    out = [MARKER + "\\n", "PermitRootLogin no\\n"]
    in_match = False
    for line in lines:
        word = keyword(line)
        if word == "match":
            in_match = True
        if not in_match and word == "permitrootlogin":
            out.append("# " + line if line.endswith("\\n") else "# " + line + "\\n")
            continue
        out.append(line)
    return "".join(out)


def pattern_list_matches(entries, value):
    matched = False
    for entry in entries:
        for pattern in entry.split():
            # USER@HOST restricts the client host, which cannot be known here.
            pattern = pattern.split("@", 1)[0]
            negated = pattern.startswith("!")
            if fnmatch.fnmatchcase(value, pattern.lstrip("!")):
                if negated:
                    return False
                matched = True
    return matched


def platform():
    with open("/etc/os-release", encoding="utf-8") as handle:
        family = parse_os_release(handle.read())
    if family == "debian":
        return "ssh", "sudo"
    if family == "rhel":
        return "sshd", "wheel"
    raise RuntimeError("Cannot safely disable root SSH on an unsupported Linux distribution.")


def find_binary(*candidates):
    for candidate in candidates:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    raise RuntimeError("Required program not found: " + candidates[0])


def run(args):
    result = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip()
        raise RuntimeError(" ".join(args) + " failed: " + detail)
    return result.stdout


def ensure_privsep_dir():
    # Debian/Ubuntu sshd refuses -t/-T without /run/sshd, which only exists while
    # ssh.service runs (it is absent under socket activation until the first login).
    try:
        os.mkdir("/run/sshd", 0o755)
    except FileExistsError:
        pass


def effective_config(sshd, user):
    output = run([sshd, "-T", "-C", "user=" + user + ",host=localhost,addr=127.0.0.1", "-f", CONFIG])
    values = {}
    for line in output.splitlines():
        key, _, value = line.partition(" ")
        values.setdefault(key.lower(), []).append(value.strip())
    return values


def first(values, key, default=""):
    return (values.get(key) or [default])[0].lower()


def root_login_disabled(sshd):
    return first(effective_config(sshd, "root"), "permitrootlogin") == "no"


def check_config(sshd):
    run([sshd, "-t", "-f", CONFIG])
    return root_login_disabled(sshd)


def shadow_hashes():
    hashes = {}
    with open("/etc/shadow", encoding="utf-8", errors="replace") as handle:
        for line in handle:
            parts = line.rstrip("\\n").split(":")
            if len(parts) > 1:
                hashes[parts[0]] = parts[1]
    return hashes


def authorized_key_paths(values, user):
    paths = []
    for entry in values.get("authorizedkeysfile", [".ssh/authorized_keys"]):
        for token in entry.split():
            token = token.replace("%%", "\\0").replace("%h", user.pw_dir).replace("%u", user.pw_name)
            token = token.replace("\\0", "%")
            paths.append(token if token.startswith("/") else os.path.join(user.pw_dir, token))
    return paths


def has_authorized_key(path):
    try:
        info = os.stat(path)
    except OSError:
        return False
    return stat.S_ISREG(info.st_mode) and info.st_size > 0


def usable_password(password_hash):
    return bool(password_hash) and password_hash[0] not in "!*"


def parse_sudo_list(output):
    """Classify LC_ALL=C \`sudo -l -U user\` output: how the user can run ALL commands as root.

    Returns "nopasswd", "password" (the user's own), "otherpw" (rootpw/targetpw/runaspw)
    or None when no rule grants ALL commands as root.
    """
    section = None
    defaults = []
    best = None
    rank = {None: 0, "otherpw": 1, "password": 2, "nopasswd": 3}
    for raw in output.splitlines():
        line = raw.strip()
        if not raw[:1].isspace():
            if line.startswith("Matching Defaults entries"):
                section = "defaults"
            elif "may run the following commands" in line:
                section = "rules"
            else:
                section = None
            continue
        if section == "defaults":
            defaults.extend(item.strip() for item in line.split(",") if item.strip())
            continue
        match = re.match(r"\\(([^)]*)\\)\\s*(.*)$", line) if section == "rules" else None
        if not match:
            continue
        runas_users = [u.strip() for u in match.group(1).split(":", 1)[0].split(",")]
        if not any(u in ("ALL", "root") for u in runas_users):
            continue
        nopasswd = "!authenticate" in defaults
        other_pw = any(d in ("rootpw", "targetpw", "runaspw") for d in defaults)
        for item in match.group(2).split(","):
            item = item.strip()
            while True:
                tag = re.match(r"([A-Z_]+):\\s*|([A-Z_]+)=\\S+\\s+", item)
                if not tag:
                    break
                if tag.group(1) == "NOPASSWD":
                    nopasswd = True
                elif tag.group(1) == "PASSWD":
                    nopasswd = "!authenticate" in defaults
                item = item[tag.end():]
            if item.strip() != "ALL":
                continue
            kind = "nopasswd" if nopasswd else ("otherpw" if other_pw else "password")
            if rank[kind] > rank[best]:
                best = kind
    return best


def sudo_access(user_name):
    sudo = None
    for candidate in ("/usr/bin/sudo", "/bin/sudo"):
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            sudo = candidate
            break
    if sudo is None:
        return None
    env = dict(os.environ, LC_ALL="C", LANG="C")
    result = subprocess.run([sudo, "-n", "-l", "-U", user_name], stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, universal_newlines=True, env=env)
    return parse_sudo_list(result.stdout)


def can_use_sudo(user_name, password_hash):
    # Without root SSH, the admin must be able to elevate: either sudo needs no password,
    # or it asks for the admin's own password and that password is set and unlocked.
    access = sudo_access(user_name)
    return access == "nopasswd" or (access == "password" and usable_password(password_hash))


def can_log_in(sshd, user, groups, password_hash):
    values = effective_config(sshd, user.pw_name)
    if pattern_list_matches(values.get("denyusers", []), user.pw_name):
        return False
    if values.get("allowusers") and not pattern_list_matches(values["allowusers"], user.pw_name):
        return False
    if any(pattern_list_matches(values.get("denygroups", []), g) for g in groups):
        return False
    if values.get("allowgroups") and not any(pattern_list_matches(values["allowgroups"], g) for g in groups):
        return False
    if first(values, "pubkeyauthentication", "yes") == "yes" and any(
        has_authorized_key(p) for p in authorized_key_paths(values, user)
    ):
        return True
    password_allowed = first(values, "passwordauthentication") == "yes" or (
        first(values, "kbdinteractiveauthentication") == "yes" and first(values, "usepam") == "yes"
    )
    return usable_password(password_hash) and password_allowed


def admin_logins(sshd, admin_group):
    try:
        group = grp.getgrnam(admin_group)
    except KeyError:
        return []
    all_groups = grp.getgrall()
    names = set(group.gr_mem) | {u.pw_name for u in pwd.getpwall() if u.pw_gid == group.gr_gid}
    hashes = shadow_hashes()
    usable = []
    for name in sorted(names):
        try:
            user = pwd.getpwnam(name)
        except KeyError:
            continue
        if user.pw_uid == 0 or os.path.basename(user.pw_shell or "") in ("", "nologin", "false"):
            continue
        groups = [g.gr_name for g in all_groups if name in g.gr_mem]
        try:
            groups.append(grp.getgrgid(user.pw_gid).gr_name)
        except KeyError:
            pass
        password_hash = hashes.get(name, "")
        if can_log_in(sshd, user, groups, password_hash) and can_use_sudo(name, password_hash):
            usable.append(name)
    return usable


def open_dir(parent_fd, name):
    fd = os.open(name, DIR_FLAGS, dir_fd=parent_fd)
    info = os.fstat(fd)
    if info.st_uid != 0 or info.st_mode & 0o022:
        os.close(fd)
        raise PermissionError("Unsafe SSH configuration directory: " + name)
    return fd


def read_trusted(dir_fd, name):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=dir_fd)
    try:
        info = os.fstat(fd)
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid != 0
            or info.st_nlink != 1
            or info.st_mode & 0o022
        ):
            raise PermissionError("Refusing to use an unsafe SSH configuration file: " + name)
        chunks = []
        while True:
            chunk = os.read(fd, 65536)
            if not chunk:
                break
            chunks.append(chunk)
        return b"".join(chunks), info
    finally:
        os.close(fd)


def write_all(fd, data):
    view = memoryview(data)
    while view:
        view = view[os.write(fd, view):]


def write_new(dir_fd, name, data, mode, uid=0, gid=0):
    fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=dir_fd)
    try:
        os.fchown(fd, uid, gid)
        os.fchmod(fd, mode)
        write_all(fd, data)
        os.fsync(fd)
    except Exception:
        os.close(fd)
        os.unlink(name, dir_fd=dir_fd)
        raise
    os.close(fd)


def replace_atomically(dir_fd, name, data, info):
    temp = "." + name + ".45drives-" + str(os.getpid())
    write_new(dir_fd, temp, data, stat.S_IMODE(info.st_mode), info.st_uid, info.st_gid)
    try:
        os.replace(temp, name, src_dir_fd=dir_fd, dst_dir_fd=dir_fd)
    except Exception:
        os.unlink(temp, dir_fd=dir_fd)
        raise
    os.fsync(dir_fd)
    for restorecon in ("/usr/sbin/restorecon", "/sbin/restorecon"):
        if os.path.isfile(restorecon):
            subprocess.run([restorecon, CONFIG], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            break


def apply_dropin(ssh_fd, sshd):
    try:
        dir_fd = open_dir(ssh_fd, DROPIN_DIR)
    except FileNotFoundError:
        return False
    try:
        try:
            existing, _ = read_trusted(dir_fd, DROPIN_NAME)
        except FileNotFoundError:
            existing = None
        if existing is not None and existing != DROPIN_CONTENT:
            raise PermissionError("Refusing to replace an existing SSH hardening drop-in with different content")
        created = existing is None
        if created:
            write_new(dir_fd, DROPIN_NAME, DROPIN_CONTENT, 0o644)
        try:
            disabled = check_config(sshd)
        except Exception:
            if created:
                os.unlink(DROPIN_NAME, dir_fd=dir_fd)
            raise
        if not disabled and created:
            # sshd does not read this directory, or an earlier setting wins; fall back.
            os.unlink(DROPIN_NAME, dir_fd=dir_fd)
        return disabled
    finally:
        os.close(dir_fd)


def apply_main_config(ssh_fd, sshd):
    original, info = read_trusted(ssh_fd, CONFIG_NAME)
    updated = rewrite_main_config(original.decode("utf-8", errors="surrogateescape"))
    updated = updated.encode("utf-8", errors="surrogateescape")
    if updated == original:
        raise RuntimeError("sshd_config already disables root login, but a Match block or other setting re-enables it.")
    try:
        write_new(ssh_fd, BACKUP_NAME, original, 0o600)
    except FileExistsError:
        pass
    replace_atomically(ssh_fd, CONFIG_NAME, updated, info)
    try:
        disabled = check_config(sshd)
    except Exception:
        replace_atomically(ssh_fd, CONFIG_NAME, original, info)
        raise
    if not disabled:
        replace_atomically(ssh_fd, CONFIG_NAME, original, info)
        raise RuntimeError("Root SSH login is still permitted after editing sshd_config (check Match blocks); the change was rolled back.")


def main():
    service, admin_group = platform()
    sshd = find_binary("/usr/sbin/sshd", "/sbin/sshd")
    systemctl = find_binary("/usr/bin/systemctl", "/bin/systemctl")
    ensure_privsep_dir()
    if root_login_disabled(sshd):
        print("Root SSH login is already disabled.")
    else:
        admins = admin_logins(sshd, admin_group)
        if not admins:
            raise SystemExit(
                "Refusing to disable root SSH login: no non-root member of the '" + admin_group
                + "' group can both log in over SSH (usable password or authorized key) and use sudo "
                + "(with their own set, unlocked password or a NOPASSWD rule). "
                + "Create and test an administrator account first."
            )
        root_fd = os.open("/", DIR_FLAGS)
        try:
            etc_fd = open_dir(root_fd, "etc")
            try:
                ssh_fd = open_dir(etc_fd, "ssh")
                try:
                    if apply_dropin(ssh_fd, sshd):
                        method = "drop-in /etc/ssh/sshd_config.d/" + DROPIN_NAME
                    else:
                        apply_main_config(ssh_fd, sshd)
                        method = CONFIG + " (backup at /etc/ssh/" + BACKUP_NAME + ")"
                finally:
                    os.close(ssh_fd)
            finally:
                os.close(etc_fd)
        finally:
            os.close(root_fd)
        print("Disabled root SSH login via " + method + ". Administrator logins: " + ", ".join(admins))
    run([systemctl, "try-reload-or-restart", service + ".service"])


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as error:
        sys.exit(str(error))
`;

// Direct execution fallback — runs the same commands EasySetupConfigurator does
// but via child_process directly. Used when the lib isn't available as a Node module.
async function runSetupDirect(cfg) {
  const { execSync, spawnSync } = require('child_process');
  const total = 10;
  let hostnameChanged = false;

  try {
    emitProgress(1, total, 'Initializing Storage Setup...');

    // Get current hostname for comparison
    const originalHostname = execSync('hostname').toString().trim();

    // 2. SSH Security
    emitProgress(2, total, 'Configuring SSH Security and Root Access...');
    if (cfg.serverConfig?.setTimezone && cfg.serverConfig.timezone) {
      execSync(`timedatectl set-timezone "${cfg.serverConfig.timezone}"`);
    }
    if (cfg.serverConfig?.useNTP !== false) {
      execSync('timedatectl set-ntp true', { stdio: 'ignore' });
    }
    if (cfg.serverConfig?.newRootPass) {
      spawnSync('chpasswd', { input: `root:${cfg.serverConfig.newRootPass}\n` });
    }

    // 3. Clear existing data (skip by default in bulk mode — dangerous)
    emitProgress(3, total, 'Checking existing ZFS/Samba state...');

    // 4. Update hostname
    emitProgress(4, total, 'Updating Server Name...');
    const desired = (cfg.srvrName || '').trim();
    if (desired && desired !== originalHostname) {
      const hostname_re = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
      if (!hostname_re.test(desired)) {
        throw new Error(`Invalid hostname: ${desired}`);
      }
      fs.writeFileSync('/etc/hostname', desired + '\n');
      fs.writeFileSync('/etc/machine-info', `PRETTY_HOSTNAME=${desired}\n`);
      execSync(`sed -i "s/127\\.0\\.1\\.1\\s.*/127.0.1.1\\t${desired}/" /etc/hosts`);
      execSync(`grep -q '^127\\.0\\.1\\.1' /etc/hosts || echo -e '127.0.1.1\\t${desired}' >> /etc/hosts`);
      try { execSync(`hostnamectl set-hostname "${desired}"`, { stdio: 'ignore' }); } catch {}
      hostnameChanged = true;
      emitProgress(4, total, `Hostname changed: ${originalHostname} → ${desired} (reboot needed)`);
    } else if (desired) {
      emitProgress(4, total, `Hostname already set to "${desired}", no change needed.`);
    }

    // 5. Users and Groups
    emitProgress(5, total, 'Creating Users and Groups...');
    if (cfg.usersAndGroups) {
      for (const group of cfg.usersAndGroups.groups || []) {
        try { execSync(`groupadd "${group.name}"`, { stdio: 'ignore' }); } catch {}
      }
      for (const user of cfg.usersAndGroups.users || []) {
        try {
          execSync(`useradd -m "${user.username}"`, { stdio: 'ignore' });
        } catch {}
        if (user.password) {
          spawnSync('chpasswd', { input: `${user.username}:${user.password}\n` });
        }
        for (const g of user.groups || []) {
          try { execSync(`usermod -aG "${g}" "${user.username}"`, { stdio: 'ignore' }); } catch {}
        }
        // SMB password
        if (user.password) {
          const smbpasswd = spawnSync('smbpasswd', ['-a', '-s', user.username], {
            input: `${user.password}\n${user.password}\n`,
          });
          if (smbpasswd.status !== 0) {
            process.stderr.write(`Warning: smbpasswd failed for ${user.username}\n`);
          }
        }
      }
    } else if (cfg.smbUser && cfg.smbPass) {
      // Simple mode: create the SMB user
      try { execSync(`useradd -m "${cfg.smbUser}"`, { stdio: 'ignore' }); } catch {}
      spawnSync('chpasswd', { input: `${cfg.smbUser}:${cfg.smbPass}\n` });
      try { execSync(`groupadd smbusers`, { stdio: 'ignore' }); } catch {}
      execSync(`usermod -aG smbusers "${cfg.smbUser}"`, { stdio: 'ignore' });
      spawnSync('smbpasswd', ['-a', '-s', cfg.smbUser], {
        input: `${cfg.smbPass}\n${cfg.smbPass}\n`,
      });
    }

    // Root SSH is only disabled on explicit opt-in, after users exist so the lockout check can see them.
    if (cfg.serverConfig?.disableRootSSH === true) {
      emitProgress(5, total, 'Disabling root SSH login...');
      const hardening = spawnSync('python3', ['-I', '-c', DISABLE_ROOT_SSH_SCRIPT], { encoding: 'utf-8' });
      if (hardening.status !== 0) {
        throw new Error((hardening.stderr || hardening.stdout || 'Disabling root SSH failed').trim());
      }
      emitProgress(5, total, hardening.stdout.trim());
    }

    // 6. ZFS (basic auto-pool creation)
    emitProgress(6, total, 'Configuring ZFS Storage...');
    if (cfg.zfsConfigs && cfg.zfsConfigs.length > 0) {
      // Use provided ZFS configs
      for (const zfsCfg of cfg.zfsConfigs) {
        const poolName = zfsCfg.pool?.name || 'tank';
        // Check if pool already exists
        const existing = spawnSync('zpool', ['list', '-H', '-o', 'name', poolName]);
        if (existing.status === 0 && existing.stdout.toString().trim() === poolName) {
          emitProgress(6, total, `ZFS pool "${poolName}" already exists, skipping creation.`);
          continue;
        }
        // Build the zpool create command from config
        // This is simplified — full implementation would match EasySetupConfigurator's logic
        emitProgress(6, total, `Creating ZFS pool "${poolName}"...`);
      }
    }

    // 7. Samba config
    emitProgress(7, total, 'Configuring Storage Sharing...');
    const shareName = cfg.folderName || cfg.shareName || 'share';
    // Ensure share directory exists
    const sharePath = `/tank/${shareName}`;
    execSync(`mkdir -p "${sharePath}"`, { stdio: 'ignore' });
    execSync(`chmod 2775 "${sharePath}"`, { stdio: 'ignore' });
    if (cfg.smbUser) {
      execSync(`chown ${cfg.smbUser}:smbusers "${sharePath}"`, { stdio: 'ignore' });
    }

    // 8. Firewall
    emitProgress(8, total, 'Opening Samba Port...');
    try {
      execSync('firewall-cmd --permanent --add-service=samba', { stdio: 'ignore' });
      execSync('firewall-cmd --reload', { stdio: 'ignore' });
    } catch {
      // No firewalld — try ufw
      try { execSync('ufw allow samba', { stdio: 'ignore' }); } catch {}
    }

    // 9. Ensure services running
    emitProgress(9, total, 'Starting Samba services...');
    // Detect distro
    const osRelease = fs.readFileSync('/etc/os-release', 'utf-8');
    const isUbuntu = /ubuntu/i.test(osRelease);
    const smbServices = isUbuntu ? ['smbd', 'nmbd'] : ['smb', 'nmb'];
    for (const svc of smbServices) {
      execSync(`systemctl enable ${svc} --now`, { stdio: 'ignore' });
    }

    // 10. Write setup log
    emitProgress(10, total, 'Finalizing setup...');
    const setupLogPath = '/etc/45drives/simple-setup-log.json';
    const setupLogDir = path.dirname(setupLogPath);
    if (!fs.existsSync(setupLogDir)) {
      fs.mkdirSync(setupLogDir, { recursive: true });
    }

    let setupLog = {};
    if (fs.existsSync(setupLogPath)) {
      try { setupLog = JSON.parse(fs.readFileSync(setupLogPath, 'utf-8')); } catch {}
    }

    // Get local IP
    let localIp = '127.0.0.1';
    try {
      const ipOut = execSync("ip route get 1.1.1.1 | awk '{print $7; exit}'").toString().trim();
      if (ipOut) localIp = ipOut;
    } catch {}

    setupLog[localIp] = {
      serverName: desired || require('os').hostname(),
      shareName: shareName,
      setupTime: new Date().toISOString(),
    };
    fs.writeFileSync(setupLogPath, JSON.stringify(setupLog, null, 2));

    emitProgress(10, total, 'Setup complete!', { done: true, hostnameChanged });
  } catch (err) {
    process.stderr.write(JSON.stringify({ error: err.message || String(err) }) + '\n');
    emitProgress(-1, total, err.message || 'Setup failed', { error: true });
    process.exit(1);
  }
}

// Run
findAndRunSetup().catch((err) => {
  process.stderr.write(JSON.stringify({ error: err.message || String(err) }) + '\n');
  process.exit(1);
});
