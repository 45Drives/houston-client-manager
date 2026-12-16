// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import { installServerDepsRemotely } from './installServerDeps';
import { ensureHoustonPackages, runBootstrapScript } from './setupSsh';

const { execCommand } = vi.hoisted(() => ({ execCommand: vi.fn() }));
vi.mock('node-ssh', () => ({
    NodeSSH: class {
        connect = vi.fn();
        dispose = vi.fn();
        execCommand = execCommand;
    },
}));
vi.mock('fs', () => ({ default: { readFileSync: () => 'test' } }));
vi.mock('./utils', () => ({}));
vi.mock('./logging', () => ({ logEvent: vi.fn() }));
vi.mock('./settingsStore', () => ({ loadSettings: () => ({ sshTimeoutMs: 1000 }) }));
vi.mock('./crossPlatformSsh', () => ({
    getAgentSocket: () => undefined,
    getKeyDir: () => '.',
    ensureKeyPair: vi.fn(),
}));
vi.mock('./setupSsh', async (original) => ({
    ...await original<typeof import('./setupSsh')>(),
    checkSSH: async () => true,
    setupSshKey: vi.fn(),
    ensureHoustonPackages: vi.fn(),
    runBootstrapScript: vi.fn(),
}));

// Run the actual probe with a synthetic Debian package database, no host repo or network.
function probe(missing: string[]) {
    return async (script: string) => {
        const fixture = `
            PATH=/dev/null
            cockpit-bridge() { :; }
            zpool() { :; }
            modinfo() { :; }
            smbd() { :; }
            dpkg() { echo 'Status: deinstall ok config-files'; }
            dpkg-query() {
                case " ${missing.join(' ')} " in
                    *" $3 "*) echo config-files ;;
                    *) case "$2" in
                        *Status*) echo installed ;;
                        *) echo 999.0 ;;
                    esac ;;
                esac
            }
        `;
        const command = script
            .replace(/if \[ -f \/etc\/os-release .*?; fi/, 'ID=debian')
            .replaceAll('/etc/apt/sources.list.d/', '/dev/null/');
        return { stdout: execFileSync('bash', ['-c', fixture + command], { encoding: 'utf8' }) };
    };
}

it.skipIf(process.platform === 'win32').each([
    ['new Broadcaster', ['houston-broadcaster', 'cockpit-super-simple-setup']],
    ['existing Broadcaster', ['cockpit-super-simple-setup']],
    ['already configured server', []],
] as const)('installs only missing setup packages on %s', async (_, missing) => {
    vi.clearAllMocks();
    execCommand.mockImplementationOnce(probe([...missing])).mockImplementation(probe([]));
    const result = await installServerDepsRemotely({ host: 'server', username: 'admin', password: '' });
    expect(result.success).toBe(true);
    expect(runBootstrapScript).not.toHaveBeenCalled();
    if (missing.length) {
        expect(ensureHoustonPackages).toHaveBeenCalledExactlyOnceWith(
            'server', 'admin', expect.any(String), '', missing, expect.any(Function),
        );
    } else {
        expect(ensureHoustonPackages).not.toHaveBeenCalled();
        expect(result.skipped).toBe(true);
    }
});
