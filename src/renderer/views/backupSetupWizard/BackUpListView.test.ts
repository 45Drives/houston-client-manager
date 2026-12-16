import { afterEach, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import BackUpListView from './BackUpListView.vue';

const ipc = vi.hoisted(() => ({
  addEventListener: vi.fn(), removeEventListener: vi.fn(), send: vi.fn(),
}));
vi.mock('@45drives/houston-common-lib', () => ({ IPCRouter: { getInstance: () => ipc } }));
vi.mock('@45drives/houston-common-ui', () => ({ Modal: {
  props: ['show'],
  template: `<div v-if="show" @vue:mounted="$emit('afterEnter')"><slot /></div>`,
} }));
vi.mock('vue-router', () => ({ useRouter: () => ({}) }));
vi.mock('../../components/CredentialsModal.vue', () => ({ default: { template: '<span />' } }));
vi.mock('../../components/calendar', () => ({ SimpleCalendar: { template: '<span />' } }));
vi.mock('../../composables/useOnboarding', () => ({
  useOnboarding: () => ({ onboarding: { value: { editTaskTourDone: false } } }),
}));
const requestTour = vi.hoisted(() => vi.fn());
vi.mock('../../composables/useTourManager', () => ({ useTourManager: () => ({ requestTour }) }));
vi.mock('../../composables/useBackupProgress', () => ({ hasLiveProgress: () => false }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('keeps local source paths separate from the destination server and share', async () => {
  const app = createApp(BackUpListView, { selectedCount: 0, runningTaskIds: [] });
  const root = document.createElement('div');
  app.mount(root);
  try {
    const sources = [String.raw`C:\Users\tester\Downloads`, '/home/tester/Downloads'];
    const tasks = sources.map((source, i) => ({
      uuid: `task-${i}`, source, host: '192.0.2.1', share: 'storage', target: 'Downloads',
      schedule: { repeatFrequency: 'day', startDate: new Date() },
    }));
    ipc.addEventListener.mock.calls[0][1](JSON.stringify({ type: 'sendBackupTasks', tasks }));
    await nextTick();
    const rows = root.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(rows).toHaveLength(sources.length);
    rows.forEach(({ cells }, i) => {
      expect(cells[3].textContent).toBe(sources[i]);
      expect(cells[3].title).toBe(sources[i]);
      expect(cells[4].textContent).toBe('192.0.2.1:storage');
    });
  } finally {
    app.unmount();
  }
});

it.each([0, 15])('anchors the edit tour to the visible controls (start minute %i)', async minute => {
  vi.stubGlobal('electron', { getOS: async () => 'linux' });
  const app = createApp(BackUpListView, { selectedCount: 0, runningTaskIds: [] });
  const root = document.createElement('div');
  const view = app.mount(root) as InstanceType<typeof BackUpListView>;
  try {
    ipc.addEventListener.mock.calls[0][1](JSON.stringify({ type: 'sendBackupTasks', tasks: [{
      uuid: '12345678', source: '/home/tester', target: 'Downloads',
      schedule: { repeatFrequency: 'hour', startDate: new Date(2026, 11, 14, 16, minute) },
    }] }));
    await nextTick();
    root.querySelector<HTMLElement>('tbody tr')!.click();
    await view.editSelectedSchedules();
    await nextTick();
    expect(requestTour).toHaveBeenCalledOnce();
    const steps: { target: string }[] = requestTour.mock.calls[0][1];
    const targets = steps.map(step => root.querySelector(step.target)?.textContent?.trim());
    expect(targets).toEqual([
      'Backup Name', expect.stringMatching(/^Source Folder.*Browse/),
      expect.stringMatching(minute ? /^Schedule Type.*Set Schedule/ : /^Schedule Type.*Backup Interval/),
      expect.stringMatching(/Samba Username.*Samba Password/), 'Save Changes',
    ]);
  } finally {
    app.unmount();
  }
});

it.each([
  { required: false, revert: false },
  { required: true, revert: false },
  { required: true, revert: true },
])('sends the Windows password only for schedule changes: %o', async ({ required, revert }) => {
  vi.stubGlobal('electron', { getOS: async () => 'win' });
  const app = createApp(BackUpListView, { selectedCount: 0, runningTaskIds: [] });
  const root = document.createElement('div');
  const view = app.mount(root) as InstanceType<typeof BackUpListView>;
  try {
    ipc.addEventListener.mock.calls[0][1](JSON.stringify({ type: 'sendBackupTasks', tasks: [{
      uuid: '12345678', source: 'C:\\Downloads', target: 'Downloads', windowsPasswordRequired: required,
      schedule: { repeatFrequency: 'hour', startDate: new Date(2026, 11, 14, 16) },
    }] }));
    await nextTick();
    root.querySelector<HTMLElement>('tbody tr')!.click();
    await view.editSelectedSchedules();
    await nextTick();
    const password = root.querySelector<HTMLInputElement>('#edit-windows-password')!;
    expect(password).not.toBeNull();
    expect(password.disabled).toBe(true);
    const interval = root.querySelector<HTMLSelectElement>('select')!;
    interval.value = 'day';
    interval.dispatchEvent(new Event('change'));
    await nextTick();
    expect(password.disabled).toBe(false);
    const save = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Save Changes'))!;
    expect(save.disabled).toBe(required);
    password.value = 'fixture';
    password.dispatchEvent(new Event('input'));
    if (revert) {
      interval.value = 'hour';
      interval.dispatchEvent(new Event('change'));
    }
    await nextTick();
    save.click();
    const payload = JSON.parse(ipc.send.mock.calls.at(-1)![2]);
    expect(payload.scheduleChanged).toBe(!revert);
    expect(payload.windowsPassword).toBe(revert ? undefined : 'fixture');
    expect(payload.task.schedule.repeatFrequency).toBe(revert ? 'hour' : 'day');
    if (revert) expect(payload.task.schedule.startDate).toBe(new Date(2026, 11, 14, 16).toISOString());
    expect(payload.task).not.toHaveProperty('windowsPassword');
  } finally {
    app.unmount();
  }
});
