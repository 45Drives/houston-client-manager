// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { deleteBackup } from './deleteBackup';

const uuid = '9e914a61-162d-486b-a4a5-419ad4757160';
const request = { uuids: [uuid], smb_host: 'nas', smb_share: 'storage', smb_user: 'tester' };
const task = {
  uuid, host: 'nas', share: 'storage', smb_user: 'tester', source: 'C:\\Downloads',
  target: `${uuid}\\PC\\C\\Downloads`, description: 'Downloads',
  schedule: { repeatFrequency: 'day' as const, startDate: new Date() },
};
const roots: string[] = [];
const platform = process.platform;
afterEach(async () => {
  Object.defineProperty(process, 'platform', { value: platform });
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) await fs.rm(root, { recursive: true, force: true });
});

it('retries a read-only Windows Downloads directory after removing its contents', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wizard-delete-'));
  roots.push(root);
  const downloads = path.join(root, uuid, 'PC', 'C', 'Downloads');
  await fs.mkdir(downloads, { recursive: true });
  await fs.writeFile(path.join(downloads, 'clip.mp4'), 'test');
  const marker = path.join(root, uuid, '.houston', 'client.json');
  await fs.mkdir(path.dirname(marker));
  await fs.writeFile(marker, '{}');
  Object.defineProperty(process, 'platform', { value: 'win32' });
  const rmdir = fs.rmdir.bind(fs);
  let refused = false;
  vi.spyOn(fs, 'rmdir').mockImplementation(async dir => {
    if (dir === downloads && !refused) {
      expect(await fs.readdir(dir)).toEqual([]);
      await fs.access(marker);
      await fs.chmod(downloads, 0o555);
      refused = true;
      throw Object.assign(new Error('EPERM: rmdir Downloads'), { code: 'EPERM' });
    }
    if (dir === downloads) expect((await fs.lstat(dir)).mode & 0o200).toBeTruthy();
    return rmdir(dir);
  });
  await expect(deleteBackup(request, [task], async () => root)).resolves.toBe(uuid);
  expect(refused).toBe(true);
  expect(await fs.readdir(root)).toEqual([]);
});

it('cleans up an interrupted Windows delete without deleting unmarked files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wizard-delete-'));
  roots.push(root);
  const downloads = path.join(root, uuid, 'PC', 'C', 'Downloads');
  await fs.mkdir(downloads, { recursive: true });
  const file = path.join(downloads, 'keep.txt');
  await fs.writeFile(file, 'keep');
  Object.defineProperty(process, 'platform', { value: 'win32' });
  await expect(deleteBackup(request, [task], async () => root)).rejects.toThrow(/verify/);
  expect(await fs.readFile(file, 'utf8')).toBe('keep');
  await fs.unlink(file);
  await expect(deleteBackup(request, [task], async () => root)).resolves.toBe(uuid);
  expect(await fs.readdir(root)).toEqual([]);
});

it('removes only the confirmed Windows task folder, including legacy markers', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wizard-delete-'));
  roots.push(root);
  const folder = path.join(root, uuid);
  await fs.mkdir(path.join(folder, '.houston'), { recursive: true });
  await fs.writeFile(path.join(folder, '.houston', 'client.json'), '{"source":"C:\\Downloads"}');
  await fs.mkdir(path.join(folder, 'PC'));
  await fs.writeFile(path.join(root, 'other'), 'kept');
  await expect(deleteBackup(request, [task], async () => root)).resolves.toBe(uuid);
  expect(await fs.readdir(root)).toEqual(['other']);
  await expect(deleteBackup(request, [task], async () => root)).rejects.toThrow(/ENOENT/);
});

it('rejects invalid, mismatched and active tasks before mounting', async () => {
  const mount = vi.fn(async () => '');
  await expect(deleteBackup({ ...request, uuids: ['..'] }, [task], mount)).rejects.toThrow(/Select/);
  await expect(deleteBackup({ ...request, smb_host: 'other' }, [task], mount)).rejects.toThrow(/changed/);
  const running = { ...task, windowsRunning: true };
  await expect(deleteBackup(request, [running], mount)).rejects.toThrow(/running/);
  expect(mount).not.toHaveBeenCalled();
});
