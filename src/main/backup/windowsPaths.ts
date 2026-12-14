import fs from 'fs';
import os from 'os';
import path from 'path';

// Task Scheduler shares these per-user files across development and packaged builds.
const root = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'houston-backups');
export const windowsScriptsDir = path.join(root, 'scripts');
export const windowsCredentialsDir = path.join(root, 'credentials');

export function windowsCredentialFile(host: string, share: string, user: string): string {
  const key = [host, share, user].map(value => value.replace(/[^A-Za-z0-9_.-]/g, '_')).join('_');
  return path.join(windowsCredentialsDir, `${key}.cred`);
}

export function existingWindowsCredentialFile(host: string, share: string, user: string): string {
  const current = windowsCredentialFile(host, share, user);
  if (fs.existsSync(current)) return current;
  const legacy = path.join(process.env.ProgramData || 'C:\\ProgramData', 'houston-backups', 'credentials',
    path.basename(`${host}_${share}_${user}.cred`));
  return fs.existsSync(legacy) ? legacy : current;
}
