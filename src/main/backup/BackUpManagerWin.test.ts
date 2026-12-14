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
const bat = path.join(directory, 'houston-backups', 'scripts', 'Houston_Backup_Task_fixture.bat');
const original = String.raw`:: uuid        = fixture
:: description = Icons
:: source      = C:\Users\tester\Icons
:: target      = fixture\desktop\Users\tester\Icons
:: START_DATE  = 2026-12-14T12:00:00.000Z
:: SMB_HOST    = 192.0.2.1
:: SMB_SHARE   = storage
:: SMB_USER    = backup`;

class Scheduler extends BackUpManagerWin {
  scripts: string[] = [];
  failUpdate = false;

  protected async runScript(script: string, name: string) {
    if (name === 'query_tasks') {
      return { stderr: '', stdout: JSON.stringify({
        Actions: [{ CimInstanceProperties: [{ Name: 'Arguments', Value: `/C "${bat}"` }] }],
        Triggers: [{ CimInstanceProperties: { StartBoundary: '2026-12-14T12:00:00' } }],
      }) };
    }
    this.scripts.push(script);
    if (this.failUpdate && name.startsWith('update_trigger')) throw new Error('Scheduler unavailable');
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

it('edits a reloaded hourly task in place without changing its share-relative destination', async () => {
  const manager = new Scheduler();
  const task = await edit(manager);
  await manager.updateSchedule(task, 'backup', 'fixture');
  expect(manager.scripts).toHaveLength(1);
  expect(manager.scripts[0]).toContain('Set-ScheduledTask');
  expect(manager.scripts[0]).toContain('2026-12-14 15:15:00');
  expect(manager.scripts[0]).toContain('-Daily');
  expect(fs.readFileSync(bat, 'utf8')).toContain(String.raw`:: target      = fixture\desktop\Users\tester\Icons`);
});

it('keeps the original script and registration if Windows rejects the new trigger', async () => {
  const manager = new Scheduler();
  const task = await edit(manager);
  task.target = '192.0.2.1:storage/fixture/desktop/Users/tester/Icons';
  manager.failUpdate = true;
  await expect(manager.updateSchedule(task, 'backup', 'fixture')).rejects.toThrow('Scheduler unavailable');
  expect(manager.scripts).toHaveLength(1);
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
