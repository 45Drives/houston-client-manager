// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => ({ app: { getPath: () => process.env.ELECTRON_USER_DATA_DIR || os.tmpdir() } }));
vi.mock('../main', () => ({ jsonLogger: { warn: vi.fn(), info: vi.fn() } }));
vi.mock('../credentialManager', () => ({ getCredentialManager: vi.fn() }));
vi.mock('./broadcasterApi', () => ({ batchEventSnippet: () => '' }));
vi.mock('../utils', async importOriginal => ({
  ...await importOriginal<typeof import('../utils')>(),
  getAssetSync: (_dir: string, name: string) => `${process.env.NODE_ENV === 'development' ? 'build/main' : 'resources'}/static/${name}`,
}));

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wizard-schedule-'));
vi.stubEnv('LOCALAPPDATA', directory);
const { BackUpManagerWin } = await import('./BackUpManagerWin');
const { windowsProgress } = await import('./progressWatcher');
vi.unstubAllEnvs();
const bat = path.join(directory, 'houston-backups', 'scripts', 'Houston_Backup_Task_12345678.bat');
const original = String.raw`:: uuid        = 12345678
:: description = Icons
:: source      = C:\Users\tester\Icons
:: target      = fixture\desktop\Users\tester\Icons
:: START_DATE  = 2026-12-14T12:00:00.000Z
:: SMB_HOST    = 192.0.2.1
:: SMB_SHARE   = storage
:: SMB_USER    = backup`;

class Scheduler extends BackUpManagerWin {
  scripts: string[] = [];
  logonType = 'S4U';
  state = 'Ready';
  failure = '';
  updateEnv?: Record<string, string>;

  protected async runScript(script: string, name: string, env?: Record<string, string>) {
    if (name === 'query_tasks') {
      return { stderr: '', stdout: JSON.stringify({
        WindowsLogonType: this.logonType,
        State: this.state,
        Actions: [{ CimInstanceProperties: [{ Name: 'Arguments', Value: `/C "${bat}"` }] }],
        Triggers: [{ CimInstanceProperties: { StartBoundary: '2026-12-14T12:00:00' } }],
      }) };
    }
    this.scripts.push(script);
    this.updateEnv = env;
    if (this.failure) throw new Error(this.failure);
    return { stdout: '', stderr: '' };
  }
}

async function edit(manager: Scheduler) {
  fs.mkdirSync(path.dirname(bat), { recursive: true });
  fs.writeFileSync(bat, original);
  const [task] = await manager.queryTasks();
  expect(task.schedule.repeatFrequency).toBe('hour');
  task.schedule = { repeatFrequency: 'day', startDate: new Date(2026, 11, 14, 15, 15) };
  return task;
}

afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

it('labels Robocopy percentages as file activity, never overall completion', () => {
  const windowsCopyActivity = (tail: string) => windowsProgress(tail)?.message ?? null;
  expect(windowsCopyActivity('99.0%\r100%\r65.1%\r')).toBe('File progress: 65%');
  expect(windowsCopyActivity('100%\r')).toBe('File progress: 100%');
  expect(windowsCopyActivity('100%\r\n[INFO] Backup task finished\r\n')).toBeNull();
  expect(windowsCopyActivity('99%\r\n[INFO] Backup task finished\r\n[INFO] Running robocopy ...')).toBe('Copying files...');
});

it('uses scan bytes and cumulative writes for the transfer, reserving 100 for success', () => {
  const first = '[Houston] Scanning\r\n[Houston] Transfer 620000000 1000000000 2 7 10000\r\n';
  expect(windowsProgress('[Houston] Scanning\r\n')).toEqual({ percent: null, message: 'Scanning files…' });
  expect(windowsProgress(first)).toEqual({ percent: 62, message: '≈620 MB / 1 GB · 2 / 7 files · 62 MB/s · 7s left' });
  expect(windowsProgress(first + '[Houston] Transfer 1000000100 1000000000 7 7 20000')).toMatchObject({ percent: 99 });
  expect(windowsProgress(first + '[INFO] Backup task finished')).toBeNull();
  expect(windowsProgress(first + '[INFO] Backup task finished rc=7\r\n')?.percent).toBe(100);
  expect(windowsProgress(first + '[INFO] Backup task finished rc=8\r\n')).toBeNull();
  expect(windowsProgress('[Houston] Transfer 0 0 0 0 0')?.percent).toBeNull();
});

it('writes parseable start and end events when upgrading an existing Windows task', async () => {
  const manager = new Scheduler();
  await edit(manager);
  expect(await manager.refreshAllTaskScripts()).toBe(1);
  const script = fs.readFileSync(bat, 'utf8');
  expect(script).toContain('/static/backup_progress.ps1"');
  expect(script).toContain('if not exist "!PROGRESS_PS!" goto :_directCopy');
  expect(script).toContain('if "!RC!"=="-196608" goto :_directCopy');
  expect(script).toMatch(/:_directCopy\r?\n[^]*?robocopy "!SOURCE!" "!DEST!" .*\/XJ .*\/MT:8.*\r?\nset "RC=!errorlevel!"/);
  const events = script.split(/\r?\n/).filter(line => line.startsWith('>> "%EVENT_LOG%" echo '))
    .map(line => JSON.parse(line.slice(line.indexOf('{')).replace(/\^(.)/g, '$1')));
  expect(events.map(event => event.event)).toEqual(['backup_start', 'backup_end']);
  for (const event of events) {
    expect(event.source).toBe(String.raw`C:\Users\tester\Icons`);
    expect(event.target).toBe(String.raw`fixture\desktop\Users\tester\Icons`);
  }
});

it('prefers the scheduled per-user credential over an older ProgramData file', async () => {
  const { existingWindowsCredentialFile } = await import('./windowsPaths');
  const legacyRoot = path.join(directory, 'legacy');
  vi.stubEnv('ProgramData', legacyRoot);
  try {
    const legacy = path.join(legacyRoot, 'houston-backups', 'credentials', 'nas_my share_user.cred');
    const current = path.join(directory, 'houston-backups', 'credentials', 'nas_my_share_user.cred');
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, '');
    expect(existingWindowsCredentialFile('nas', 'my share', 'user')).toBe(legacy);
    fs.mkdirSync(path.dirname(current), { recursive: true });
    fs.writeFileSync(current, '');
    expect(existingWindowsCredentialFile('nas', 'my share', 'user')).toBe(current);
  } finally {
    vi.unstubAllEnvs();
  }
});

it('refreshes a shared task when switching builds without rewriting a running script', async () => {
  const manager = new Scheduler();
  await edit(manager);
  try {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ELECTRON_USER_DATA_DIR', path.join(directory, 'dev-profile'));
    expect(await manager.refreshAllTaskScripts()).toBe(1);
    expect(fs.readFileSync(bat, 'utf8')).toContain('build/main/static/mount_smb.bat');
    expect(await manager.refreshAllTaskScripts()).toBe(0);
    vi.stubEnv('ELECTRON_USER_DATA_DIR', path.join(directory, 'installed-profile'));
    expect(await manager.refreshAllTaskScripts()).toBe(1);
    expect(fs.readFileSync(bat, 'utf8')).toContain('installed-profile');
    vi.stubEnv('NODE_ENV', 'production');
    manager.state = 'Running';
    expect(await manager.refreshAllTaskScripts()).toBe(0);
    manager.state = 'Ready';
    expect(await manager.refreshAllTaskScripts()).toBe(1);
    expect(fs.readFileSync(bat, 'utf8')).toContain('resources/static/mount_smb.bat');
  } finally {
    vi.unstubAllEnvs();
  }
});

it('keeps the registered trigger and Windows sign-in untouched on a rename', async () => {
  const manager = new Scheduler();
  manager.logonType = 'Password';
  await edit(manager);
  const [task] = await manager.queryTasks();
  task.name = 'Renamed';
  await manager.updateSchedule(task, 'backup', 'share-pass', undefined, false);
  expect(manager.scripts).toHaveLength(0);
  expect(fs.readFileSync(bat, 'utf8')).toContain(':: name        = Renamed');
});

it('edits a reloaded hourly task in place without changing its share-relative destination', async () => {
  const manager = new Scheduler();
  const task = await edit(manager);
  await manager.updateSchedule(task, 'backup', 'fixture');
  expect(manager.scripts).toHaveLength(1);
  expect(manager.scripts[0]).toContain('Set-ScheduledTask');
  expect(manager.scripts[0]).toContain('2026-12-14 15:15:00');
  expect(manager.scripts[0]).toContain('-Daily');
  expect(manager.updateEnv).toBeUndefined();
  expect(fs.readFileSync(bat, 'utf8')).toContain(String.raw`:: target      = fixture\desktop\Users\tester\Icons`);
});

it('keeps the original script and registration if Windows rejects the new trigger', async () => {
  const manager = new Scheduler();
  const task = await edit(manager);
  task.target = '192.0.2.1:storage/fixture/desktop/Users/tester/Icons';
  manager.failure = 'Scheduler unavailable';
  await expect(manager.updateSchedule(task, 'backup', 'fixture')).rejects.toThrow('Scheduler unavailable');
  expect(manager.scripts).toHaveLength(1);
  expect(fs.readFileSync(bat, 'utf8')).toBe(original);
});

it.each(['day', 'month'] as const)('updates a password-backed %s trigger without writing the Windows password', async frequency => {
  const manager = new Scheduler();
  manager.logonType = 'Password';
  const task = await edit(manager);
  expect(task).toMatchObject({ windowsPasswordRequired: true });
  task.schedule.repeatFrequency = frequency;
  await expect(manager.updateSchedule(task, 'backup', 'share-pass')).rejects.toThrow('Windows sign-in password');
  expect(manager.scripts).toHaveLength(0);
  await manager.updateSchedule(task, 'backup', 'share-pass', 'windows-fixture');
  expect(manager.updateEnv?.HOUSTON_WIN_ACCOUNT_PASSWORD).toBe('windows-fixture');
  expect(manager.scripts).toHaveLength(1);
  expect(manager.scripts[0]).toContain('$env:HOUSTON_WIN_ACCOUNT_PASSWORD');
  expect(manager.scripts[0]).not.toMatch(/windows-fixture|share-pass|Unregister-ScheduledTask/);
  expect(fs.readFileSync(bat, 'utf8')).not.toContain('windows-fixture');
});

it('reports Windows logon failure without showing the PowerShell command', async () => {
  const manager = new Scheduler();
  manager.logonType = '1';
  const task = await edit(manager);
  manager.failure = 'Command failed: powershell HRESULT 0x8007052e,Set-ScheduledTask';
  await expect(manager.updateSchedule(task, 'backup', 'share-pass', 'incorrect')).rejects.toThrow(/^Windows rejected/);
  expect(fs.readFileSync(bat, 'utf8')).toBe(original);
});

it('rejects invalid host metadata before touching the scheduled task', async () => {
  const manager = new Scheduler();
  const task = await edit(manager);
  task.host = 'invalid/host';
  await expect(manager.updateSchedule(task, 'backup', 'fixture')).rejects.toThrow('Host contains invalid path characters');
  expect(manager.scripts).toHaveLength(0);
  expect(fs.readFileSync(bat, 'utf8')).toBe(original);
});
