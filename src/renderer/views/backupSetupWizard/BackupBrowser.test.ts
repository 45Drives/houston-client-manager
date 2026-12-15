import { expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import BackupBrowser from './BackupBrowser.vue';

const ipc = vi.hoisted(() => ({
  addEventListener: vi.fn(), removeEventListener: vi.fn(), send: vi.fn(), push: vi.fn(), confirm: vi.fn(),
}));
vi.mock('@45drives/houston-common-lib', () => ({ IPCRouter: { getInstance: () => ipc } }));
vi.mock('@45drives/houston-common-ui', () => ({
  confirm: () => ({ unwrapOr: ipc.confirm }), useEnterToAdvance: vi.fn(),
}));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: ipc.push }) }));
vi.mock('../../composables/useHeader', () => ({ useHeader: vi.fn() }));
vi.mock('../../composables/useOnboarding', () => ({
  useOnboarding: () => ({ onboarding: { value: { backupBrowserTourDone: true } } }),
}));
vi.mock('../../composables/useTourManager', () => ({ useTourManager: () => ({}) }));

it('waits for confirmation, keeps the backup on error and navigates back only on success', async () => {
  const uuid = '9e914a61-162d-486b-a4a5-419ad4757160';
  const app = createApp(BackupBrowser, { tasks: [{
    uuid, source: 'C:\\Downloads', target: `${uuid}\\PC\\C\\Downloads`, host: 'nas', share: 'storage',
    smb_user: 'tester', description: 'Downloads', schedule: { startDate: new Date(), repeatFrequency: 'day' },
  }] });
  const root = document.createElement('div');
  app.mount(root);
  try {
    const receive = async (response: object) => {
      for (const [, handler] of ipc.addEventListener.mock.calls) handler(JSON.stringify(response));
      await nextTick();
    };
    await receive({ type: 'fetchFilesFromBackupResult', result: { error: 'Share inaccessible' } });
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Share inaccessible');
    expect(root.textContent).not.toContain('No files found');
    await receive({ type: 'fetchFilesFromBackupResult', result: ['PC/C/Downloads/clip.mp4'] });
    const button = root.querySelector<HTMLButtonElement>('[data-tour="restore-actions"] button:last-child.btn-secondary')!;
    expect(button.disabled).toBe(true);
    const checkbox = root.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    checkbox.click();
    await nextTick();
    expect(button.disabled).toBe(false);
    checkbox.click();
    await nextTick();
    expect(button.disabled).toBe(true);
    checkbox.click();
    await nextTick();
    ipc.send.mockClear();
    ipc.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    button.click();
    await nextTick();
    expect(ipc.send).not.toHaveBeenCalled();
    button.click();
    await nextTick();
    await nextTick();
    expect(button.disabled).toBe(true);
    expect(JSON.parse(ipc.send.mock.calls[0][2])).toMatchObject({ type: 'deleteBackups', data: { uuids: [uuid] } });
    await receive({ type: 'deleteBackupsCompleted', error: 'Access denied', uuids: [] });
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Access denied');
    expect(button.disabled).toBe(false);
    expect(ipc.push).not.toHaveBeenCalled();
    button.click();
    await nextTick();
    await receive({ type: 'deleteBackupsCompleted', uuids: [uuid] });
    expect(ipc.push).toHaveBeenCalledWith({ name: 'backup-manage' });
  } finally {
    app.unmount();
  }
});
