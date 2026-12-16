import { expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { useSettings } from '../../composables/useSettings'
import { useBulkSetup } from '../../composables/useBulkSetup'
import { useSettingsModal } from '../../composables/useSettingsModal'
import { useTourManager } from '../../composables/useTourManager'
import SettingsModal from '../backupSetupWizard/SettingsModal.vue'
import BulkSetupView from './BulkSetupView.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({}) }))
vi.mock('@45drives/houston-common-ui', () => ({ reportSuccess: vi.fn() }))
vi.mock('../../components/commander', () => ({ CommanderToolTip: { template: '<span />' } }))
vi.mock('../../composables/useUpdates', () => ({ useUpdates: () => ({}) }))
vi.mock('../../composables/useServerDiscovery', () => ({ useServerDiscovery: () => ({ discoveryState: { servers: [] } }) }))
vi.mock('../../composables/useServers', () => ({
  useServers: () => ({ savedServers: ref([]), displayServers: ref([]), refresh: vi.fn() }),
}))

it('updates password errors and deployment readiness as the user corrects a failed preflight', async () => {
  const invoke = vi.fn(async () => ({ guidedToursEnabled: false }))
  vi.stubGlobal('electron', { ipcRenderer: { invoke, on: vi.fn(), removeListener: vi.fn() } })
  let bulk!: ReturnType<typeof useBulkSetup>
  const app = createApp({
    setup() {
      bulk = useBulkSetup()
      return () => h(BulkSetupView)
    },
  })
  const root = document.createElement('div')
  try {
    app.mount(root)
    bulk.addServer({ serverName: 'storage', password: 'fixture', smbUser: 'files', smbPass: 'Short1!', smbPassConfirm: 'Short1!' })
    await nextTick()
    Object.assign(bulk.servers.value[0], {
      host: '192.0.2.1', validated: true,
      diskInfo: { availableDisks: [{ name: 'sda', type: 'SSD', size: '1T' }], existingPools: [] },
    })
    await nextTick()
    const inputs = root.querySelectorAll<HTMLInputElement>('[data-tour=bulk-smb] input[type=password]')
    expect(inputs).toHaveLength(2)
    expect(root.textContent).not.toContain('at least 8')
    root.querySelector<HTMLButtonElement>('[data-tour=bulk-deploy]')!.click()
    await nextTick()
    await nextTick()
    expect(root.textContent).toContain('at least 8')
    for (const input of inputs) {
      input.value = 'Sample7!'
      input.dispatchEvent(new Event('input'))
      await nextTick()
      expect(root.textContent).not.toContain('at least 8')
      expect(bulk.readyServers.value.length).toBe(input === inputs[0] ? 0 : 1)
    }
    expect(root.textContent).toContain('Passwords match')
    expect(root.textContent).not.toContain('Deploy blocked')
  } finally {
    bulk.clearAll()
    app.unmount()
    vi.unstubAllGlobals()
  }
})

it('replays a completed bulk tour after closing Settings without visiting Backup Manager', async () => {
  vi.useFakeTimers()
  const initial = {
    guidedToursEnabled: true,
    showNotifications: true,
    onboarding: { bulkSetupTourDone: true, settingsTourDone: true },
  }
  const invoke = vi.fn(async (channel, patch) => {
    if (channel === 'settings:get') return initial
    if (channel === 'settings:set') return { ...initial, ...patch }
  })
  vi.stubGlobal('electron', { ipcRenderer: { invoke, on: vi.fn(), removeListener: vi.fn() } })
  const { settingsModalOpen, openSettingsModal, closeSettingsModal } = useSettingsModal()
  const root = document.createElement('div')
  const app = createApp(() => [
    h(BulkSetupView),
    h(SettingsModal, { open: settingsModalOpen.value, onClose: closeSettingsModal }),
  ])
  try {
    await useSettings().reload()
    const { activeTour } = useTourManager()
    app.mount(root)
    await vi.advanceTimersByTimeAsync(600)
    expect(activeTour.value).toBeNull()
    openSettingsModal()
    await vi.advanceTimersByTimeAsync(400)
    const button = (label: string) => Array.from(root.querySelectorAll('button'))
      .find(el => el.textContent?.trim() === label)!
    button('Display').click()
    await nextTick()
    expect(button('Reset').disabled).toBe(false)
    button('Reset').click()
    await vi.advanceTimersByTimeAsync(600)
    expect(button('Reset').disabled).toBe(true)
    expect(activeTour.value).toBeNull()
    button('Cancel').click()
    await vi.advanceTimersByTimeAsync(600)
    expect(activeTour.value?.id).toBe('bulk-setup')
  } finally {
    app.unmount()
    closeSettingsModal()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
