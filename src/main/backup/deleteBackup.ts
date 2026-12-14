import fs from 'fs/promises';
import path from 'path';
import type { BackUpTask } from '@45drives/houston-common-lib';
import { isBackupRunning } from './runRegistry';

export async function deleteBackup(
  request: { uuids: unknown; smb_host: string; smb_share: string; smb_user: string },
  tasks: BackUpTask[],
  mount: (host: string, share: string, user: string) => Promise<string>,
) {
  const ids = request.uuids;
  if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ids[0])) {
    throw new Error('Select one backup to delete.');
  }
  const uuid = ids[0];
  const task = tasks.find(t => t.uuid === uuid);
  if (!task?.host || !task.share || !task.smb_user || task.host !== request.smb_host ||
      task.share !== request.smb_share || task.smb_user !== request.smb_user) {
    throw new Error('Backup task changed or no longer exists. Refresh the task list.');
  }
  if (await isBackupRunning(uuid) || ('windowsRunning' in task && task.windowsRunning)) {
    throw new Error('Stop the running backup before deleting its files.');
  }
  const target = task.target.replace(/\\/g, '/');
  const prefix = `${task.host}:${task.share}/`;
  const relative = target.startsWith(prefix) ? target.slice(prefix.length) : target.replace(/^\//, '');
  if (!relative.startsWith(`${uuid}/`)) throw new Error('Backup folder does not match this task.');

  const root = await mount(task.host, task.share, task.smb_user);
  if (!root || !path.isAbsolute(root)) throw new Error('Could not mount the backup share.');
  const folder = path.join(root, uuid);
  const marker = path.join(folder, '.houston');
  // Legacy Windows markers can contain invalid JSON. Check the layout without following links.
  if (!(await fs.lstat(folder)).isDirectory() || !(await fs.lstat(marker)).isDirectory() ||
      !(await fs.lstat(path.join(marker, 'client.json'))).isFile()) {
    throw new Error('Could not verify the backup folder on the share.');
  }
  await fs.rm(folder, { recursive: true });
  return uuid;
}
