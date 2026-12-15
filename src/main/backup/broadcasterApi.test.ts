// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('electron', () => ({ app: { getPath: () => '/unused' } }));
vi.mock('@45drives/houston-common-lib', () => ({}));
import {
  bashEventSnippet, bashEventSnippetMac, batchEventSnippet, checkBroadcasterUpdate,
  getToken, registrationError, removeBackupConfig, reportAuditEvent, requestToken,
} from './broadcasterApi';

const directories: string[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
  for (const directory of directories.splice(0)) {
    for (const filename of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, filename));
    fs.rmdirSync(directory);
  }
});

describe('manual server update check', () => {
  function mockCheck(body: object, status = 200) {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ token: 'fixture-token' }))
      .mockResolvedValueOnce(Response.json(body, { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  it('checks only the selected server as staff and shows both versions', async () => {
    const fetch = mockCheck({ updateAvailable: true, installedVersion: '2.6.3', candidateVersion: '2.7.0' });
    await expect(checkBroadcasterUpdate('192.0.2.1', 'admin', 'test')).resolves.toMatch(/2\.7\.0.*2\.6\.3/);
    expect(JSON.parse(fetch.mock.calls[0][1].body).loginIntent).toBe('staff');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith('http://192.0.2.1:9095/api/admin/broadcaster-update-check',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer fixture-token' }) }));
  });

  it.each([
    [{ installedVersion: '2.6.3' }, 'up to date'],
    [{ checkDisabled: true }, 'disabled'],
    [{ entitlementExpired: true }, 'expired'],
  ] as const)('distinguishes negative results: %j', async (fields, message) => {
    mockCheck({ updateAvailable: false, ...fields });
    await expect(checkBroadcasterUpdate('192.0.2.1', 'admin', 'test')).resolves.toContain(message);
  });

  it.each([403, 409, 200])('rejects failed or incomplete checks (HTTP %i)', async status => {
    mockCheck({ updateAvailable: true, installedVersion: '2.6.3' }, status);
    await expect(checkBroadcasterUpdate('192.0.2.1', 'admin', 'test')).rejects.toThrow();
  });
});

describe('broadcaster login intent', () => {
  it('gives admin guidance for rejected registrations without hiding specific access errors', () => {
    expect(registrationError('Registration', 401, { error: 'session_expired' })).toContain('administrator access');
    expect(registrationError('Login', 401, { error: 'Invalid credentials' })).toContain('admin username and password');
    expect(registrationError('Login', 401, { error: 'mfa_required', message: 'Two-step sign-in required.' }))
      .toBe('Two-step sign-in required.');
  });

  it('keeps backup logins unchanged and identifies interactive staff logins', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ token: 'fixture-token' })));
    vi.stubGlobal('fetch', fetch);

    await expect(getToken('192.0.2.1', 'alice', 'test-password')).resolves.toBe('fixture-token');
    await expect(getToken('192.0.2.1', 'alice', 'test-password', 'staff')).resolves.toBe('fixture-token');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      username: 'alice', password: 'test-password', clientId: '',
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      username: 'alice', password: 'test-password', clientId: '', loginIntent: 'staff',
    });
  });

  it('uses the staff intent for audit reporting but not backup configuration removal', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) =>
      new Response(url.endsWith('/api/login') ? JSON.stringify({ token: 'fixture-token' }) : '{}'));
    vi.stubGlobal('fetch', fetch);

    await expect(reportAuditEvent('192.0.2.1', 'alice', 'test-password', {
      action: 'server:setup', outcome: 'success',
    })).resolves.toBe(true);
    await expect(removeBackupConfig('192.0.2.1', 'alice', 'test-password', 'backup-a')).resolves.toBe(true);
    const logins = fetch.mock.calls.filter(([url]) => url.endsWith('/api/login'));
    expect(JSON.parse(logins[0][1].body).loginIntent).toBe('staff');
    expect(JSON.parse(logins[1][1].body)).not.toHaveProperty('loginIntent');
  });
});

describe('Storage Wizard version handshake', () => {
  it('identifies its version on interactive logins', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ token: 'fixture-token' })));
    vi.stubGlobal('fetch', fetch);

    await getToken('192.0.2.1', 'alice', 'test-password');
    const { version } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../package.json'), 'utf8'));
    expect(fetch.mock.calls[0][1].headers['X-Storage-Wizard-Version']).toBe(version);
  });

  it('reports the server message when the server needs a newer Storage Wizard', async () => {
    const message = 'This server needs Storage Wizard 9.0.0 or newer. Update Storage Wizard, then sign in again.';
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(
      JSON.stringify({ error: 'client_update_required', app: 'storage-wizard', message }), { status: 426 })));

    await expect(requestToken('192.0.2.1', 'alice', 'test-password', 'staff'))
      .resolves.toEqual({ token: null, updateRequired: message });
    await expect(getToken('192.0.2.1', 'alice', 'test-password')).resolves.toBeNull();
  });

  it('keeps ordinary sign-in failures distinct from update-required', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ error: 'Invalid credentials' }), { status: 401 })));

    await expect(requestToken('192.0.2.1', 'alice', 'wrong')).resolves.toEqual({ token: null });
  });
});

describe('scoped backup-event scripts', () => {
  // Runs the generated POSIX scripts with bash and shebang fake binaries, which Windows hosts lack.
  it.skipIf(process.platform === 'win32').each(['linux', 'mac'])('binds %s reporting to the install and safely encodes credentials/events', platform => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-reporting-'));
    directories.push(directory);
    fs.writeFileSync(path.join(directory, 'curl'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const body = JSON.parse(fs.readFileSync(0, 'utf8'));
const login = args.some(arg => arg.endsWith('/api/login'));
const header = login ? null : fs.readFileSync(3, 'utf8');
fs.appendFileSync(process.env.CAPTURE_FILE, JSON.stringify({args, body, header}) + '\\n');
if (login) process.stdout.write('{"token":"fixture-token"}');
`, { mode: 0o700 });
    fs.writeFileSync(path.join(directory, 'security'), '#!/bin/bash\nprintf \'%s\' "$FIXTURE_PASSWORD"\n', { mode: 0o700 });
    const password = 'quote" slash\\ dollar$ backtick` unicode\u00e9';
    const error = 'failed "file"\\path\nnext\tline\u0001';
    const credentials = path.join(directory, 'credential');
    fs.writeFileSync(credentials, `username=alice\npassword=${password}\n`, { mode: 0o600 });
    const snippet = platform === 'linux'
      ? bashEventSnippet('192.0.2.1', 'end', 'backup-a')
      : bashEventSnippetMac('192.0.2.1', 'end', 'backup-a', 'keychain-service', 'alice');
    const script = path.join(directory, 'report.sh');
    fs.writeFileSync(script, snippet);
    execFileSync('bash', ['-n', script]);
    const capture = path.join(directory, 'requests');
    execFileSync('bash', [script], {
      env: {
        ...process.env, PATH: `${directory}:${process.env.PATH}`, CAPTURE_FILE: capture,
        SMB_USER: 'alice', CRED_FILE: credentials, INSTALL_ID: 'client-a', FIXTURE_PASSWORD: password,
        _BCAST_STATUS: 'failed', _BCAST_ERROR: error,
      },
    });
    const calls = fs.readFileSync(capture, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(calls).toHaveLength(2);
    expect(calls[0].body).toEqual({ username: 'alice', password, clientId: 'client-a' });
    expect(calls[1].body).toEqual({
      backup_uuid: 'backup-a', client_id: 'client-a', event_type: 'end', status: 'failed', error,
    });
    expect(calls[1].header).toBe('Authorization: Bearer fixture-token\n');
    for (const call of calls) {
      expect(call.args.join(' ')).not.toContain(password);
      expect(call.args.join(' ')).not.toContain('fixture-token');
    }
  });

  it('binds Windows login and reporting to the same delayed-expansion install ID', () => {
    const script = batchEventSnippet('192.0.2.1', 'end', 'backup-a');
    expect(script).toContain("password=$cred['password']; clientId='!INSTALL_ID!'");
    expect(script).toContain("client_id='!INSTALL_ID!'");
  });
});
