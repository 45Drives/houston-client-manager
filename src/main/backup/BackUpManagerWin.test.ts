// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));
vi.mock('../main', () => ({ jsonLogger: { warn: vi.fn() } }));
vi.mock('../credentialManager', () => ({ getCredentialManager: vi.fn() }));
vi.mock('./broadcasterApi', () => ({ batchEventSnippet: () => '' }));
vi.mock('../utils', async importOriginal => ({
  ...await importOriginal<typeof import('../utils')>(),
  getMountSmbScript: () => 'mount_smb.bat',
}));

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wizard-schedule-'));
vi.stubEnv('LOCALAPPDATA', directory);
const { BackUpManagerWin } = await import('./BackUpManagerWin');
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
  failure = '';
  updateEnv?: Record<string, string>;

  protected async runScript(script: string, name: string, env?: Record<string, string>) {
    if (name === 'query_tasks') {
      return { stderr: '', stdout: JSON.stringify({
        WindowsLogonType: this.logonType,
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
