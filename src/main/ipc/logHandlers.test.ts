// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { registerLogHandlers } from './logHandlers';

const { handle, getLoginCredentials } = vi.hoisted(() => ({ handle: vi.fn(), getLoginCredentials: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: () => '/unused' }, ipcMain: { handle } }));
vi.mock('../credentialManager', () => ({ getCredentialManager: () => ({ getLoginCredentials }) }));
vi.mock('@45drives/houston-common-lib', () => ({}));

registerLogHandlers(vi.fn());
const read = handle.mock.calls.find(([channel]) => channel === 'logs:read-server')![1];
const saved = { username: 'admin', password: 'fixture' };
const logs = () => Response.json({ ok: true, entries: [], files: [] });
const challenge = () => new Response(null, { status: 401 });

afterEach(() => {
  vi.unstubAllGlobals();
  getLoginCredentials.mockReset();
});

it('uses a saved admin login on challenge, caches its token and renews it on expiry', async () => {
  const ip = '192.0.2.1';
  getLoginCredentials.mockReturnValue(saved);
  const fetch = vi.fn()
    .mockResolvedValueOnce(challenge()).mockResolvedValueOnce(Response.json({ token: 'first' })).mockResolvedValueOnce(logs())
    .mockResolvedValueOnce(logs())
    .mockResolvedValueOnce(challenge()).mockResolvedValueOnce(Response.json({ token: 'second' })).mockResolvedValueOnce(logs());
  vi.stubGlobal('fetch', fetch);
  for (let i = 0; i < 3; i++) {
    await expect(read({}, { ip })).resolves.toEqual({ ok: true, entries: [], files: [] });
  }
  expect(getLoginCredentials).toHaveBeenCalledTimes(2);
  expect(getLoginCredentials).toHaveBeenCalledWith(ip);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ ...saved, loginIntent: 'staff' });
  expect(fetch.mock.calls[3][1].headers.Authorization).toBe('Bearer first');
  expect(fetch.mock.calls[6][1].headers.Authorization).toBe('Bearer second');
});

it('returns to the prompt after one rejected vault login and honors manual credentials', async () => {
  const ip = '192.0.2.2';
  getLoginCredentials.mockReturnValue(saved);
  const fetch = vi.fn().mockResolvedValueOnce(challenge()).mockResolvedValueOnce(challenge())
    .mockResolvedValueOnce(Response.json({ token: 'manual' })).mockResolvedValueOnce(logs());
  vi.stubGlobal('fetch', fetch);
  await expect(read({}, { ip })).resolves.toMatchObject({ needsLogin: true });
  await expect(read({}, { ip, username: 'other', password: 'manual' })).resolves.toMatchObject({ ok: true });
  expect(getLoginCredentials).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[2][1].body).username).toBe('other');
});

it('does not query the vault for anonymous reads or send an SSH-only login', async () => {
  const ip = '192.0.2.3';
  const fetch = vi.fn().mockResolvedValueOnce(logs()).mockResolvedValueOnce(challenge());
  vi.stubGlobal('fetch', fetch);
  await expect(read({}, { ip })).resolves.toMatchObject({ ok: true });
  expect(getLoginCredentials).not.toHaveBeenCalled();
  getLoginCredentials.mockReturnValue({ username: 'admin', password: '', sshKeyPath: 'key' });
  await expect(read({}, { ip })).resolves.toMatchObject({ needsLogin: true });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('reports server failures rather than prompting for another password', async () => {
  getLoginCredentials.mockReturnValue(saved);
  const fetch = vi.fn().mockResolvedValueOnce(challenge()).mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  const result = await read({}, { ip: '192.0.2.4' });
  expect(result.error).toContain('503');
  expect(result.needsLogin).toBeFalsy();
});
