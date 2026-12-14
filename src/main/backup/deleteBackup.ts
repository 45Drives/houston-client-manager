import fs from 'fs/promises';
import path from 'path';
import type { BackUpTask } from '@45drives/houston-common-lib';
import { isBackupRunning } from './runRegistry';

const unverified = 'Could not verify the backup folder on the share.';

async function removeWindowsDirectory(dir: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rmdir(dir);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (!code || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(code)) throw error;
      if (attempt === 3) {
        throw new Error(`Windows could not remove "${dir}" (${code}). Close open files and check that the SMB user has delete permission.`);
      }
      // Robocopy preserves folder attributes. Node clears read-only on files, not on rmdir.
      if (attempt === 0 && (code === 'EPERM' || code === 'EACCES')) {
        const stat = await fs.lstat(dir);
        if (!stat.isDirectory()) throw error;
        if (!(stat.mode & 0o200)) await fs.chmod(dir, stat.mode | 0o200);
      }
      await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
}

async function removeWindowsTree(dir: string, backupRoot: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  // Keep the marker for a retry if any payload file or directory is locked.
  if (dir === backupRoot) entries.sort((a, b) => Number(a.name === '.houston') - Number(b.name === '.houston'));
  for (const entry of entries) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) await removeWindowsTree(child, backupRoot);
    else await fs.rm(child, { maxRetries: 3, retryDelay: 150 });
  }
  await removeWindowsDirectory(dir);
}

// Older recursive deletes could remove the marker first. Only rmdir the saved
// path's empty remnants in that case; never unlink files or follow links.
async function removeEmptyRemnants(dir: string, parts: string[]) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  if (entries.length) {
    const [entry] = entries;
    if (entries.length !== 1 || !entry.isDirectory() || entry.name !== parts[0]) throw new Error(unverified);
    await removeEmptyRemnants(path.join(dir, entry.name), parts.slice(1));
  }
  await removeWindowsDirectory(dir);
}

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
  if (!(await fs.lstat(folder)).isDirectory()) throw new Error(unverified);
  try {
    if (!(await fs.lstat(marker)).isDirectory() ||
        !(await fs.lstat(path.join(marker, 'client.json'))).isFile()) throw new Error(unverified);
  } catch (error) {
    if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    await removeEmptyRemnants(folder, relative.split('/').slice(1));
    return uuid;
  }
  if (process.platform === 'win32') await removeWindowsTree(folder, folder);
  else await fs.rm(folder, { recursive: true });
  return uuid;
}
