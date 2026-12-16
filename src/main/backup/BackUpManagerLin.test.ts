// @vitest-environment node
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wizard-linux-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
beforeEach(() => {
  fs.rmSync(path.join(dir, 'logs'), { recursive: true, force: true });
  fs.rmSync(path.join(dir, 'share'), { recursive: true, force: true });
});
vi.mock('@45drives/houston-common-lib', () => ({ backupTaskTag: 'fixture' }));
vi.mock('electron', () => ({ app: { getPath: () => dir } }));
vi.mock('../main', () => ({ jsonLogger: {} }));
vi.mock('../utils', () => ({}));
vi.mock('../credentialManager', () => ({}));
vi.mock('../installDepsPopup', () => ({}));
vi.mock('./CheckSmbStatus', () => ({}));
vi.mock('./progressWatcher', () => ({ LIN_STATE_DIR: dir }));
vi.mock('./broadcasterApi', () => ({
  bashEventSnippet: (_host: string, event: string) =>
    event === 'end' ? 'echo "reported: $_BCAST_STATUS"' : '',
}));
const { BackUpManagerLin } = await import('./BackUpManagerLin');

class Scheduler extends BackUpManagerLin {
  generate(source: string) {
    const script = path.join(dir, 'backup.sh');
    this.generateBackupScript({
      uuid: 'fixture', source, description: 'Fixture', target: 'client/docs',
      host: 'server.local', share: 'storage',
      schedule: { repeatFrequency: 'hour', startDate: new Date() },
    }, 'backup', '', script);
    return fs.readFileSync(script, 'utf8').replace(/^MOUNT_DIR=.*$/m, 'MOUNT_DIR="$PWD/share"');
  }
}

it.skipIf(process.platform !== 'linux')('fails a missing source before touching the share and records one failure', () => {
  const source = path.join(dir, 'New Folder');
  const script = new Scheduler().generate(source);
  const result = spawnSync('bash', ['-c', 'mountpoint() { return 0; }; umount() { :; };\n' + script],
    { cwd: dir, encoding: 'utf8' });
  expect(result.status).toBe(16);
  expect(result.stdout).toContain(`Backup source does not exist: ${source}`);
  expect(result.stdout).toContain('reported: failure');
  expect(result.stdout).not.toContain('Backup task completed');
  expect(fs.existsSync(path.join(dir, 'share'))).toBe(false);
  const events = fs.readFileSync(path.join(dir, 'logs', '45drives_backup_events.json'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line)).filter(event => event.event === 'backup_end');
  expect(events).toEqual([expect.objectContaining({ status: 'failure' })]);
});

it.skipIf(process.platform !== 'linux').each([0, 23, 24])('classifies rsync exit %i after preflight', code => {
  const script = new Scheduler().generate(dir);
  const result = spawnSync('bash', ['-c', `
    mountpoint() { return 0; }
    umount() { :; }
    rsync() { return ${code}; }
    ${script}
  `], { cwd: dir, encoding: 'utf8' });
  expect(result.status).toBe(code === 23 ? 23 : 0);
  expect(result.stdout).toContain(code === 23 ? 'reported: failure' : 'reported: success');
  expect(result.stdout).toContain(code === 23 ? 'Backup task failed' : 'Backup task completed');
});
