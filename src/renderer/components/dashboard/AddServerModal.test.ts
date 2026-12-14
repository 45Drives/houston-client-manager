import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { discoveryStateInjectionKey } from '../../keys/injection-keys'
import AddServerModal from './AddServerModal.vue'

const { invoke, addServer } = vi.hoisted(() => ({ invoke: vi.fn(), addServer: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({}) }))
vi.mock('../commander', () => ({ CommanderToolTip: { template: '<span />' } }))
vi.mock('@45drives/houston-common-ui', () => ({
    Modal: { template: `<div v-if="$attrs.show" @click.self="$emit('clickOutside')"><slot /></div>` },
}))
vi.mock('../../composables/useOnboarding', () => ({
    useOnboarding: () => ({ onboarding: { value: { addExistingServerTourDone: true } } }),
}))
vi.mock('../../composables/useTourManager', () => ({ useTourManager: () => ({}) }))
vi.mock('../../composables/useServers', () => ({
    useServers: () => ({
        savedServers: { value: [{ host: '192.0.2.1', username: 'root' }] },
        refresh: vi.fn(), addServer,
    }),
}))

let unmount: () => void
afterEach(() => {
    unmount()
    vi.unstubAllGlobals()
    vi.resetAllMocks()
})

async function open(ip = '192.0.2.2') {
    vi.stubGlobal('electron', { ipcRenderer: { invoke, on: vi.fn(), removeListener: vi.fn(), removeAllListeners: vi.fn() } })
    const root = document.createElement('div')
    document.body.append(root)
    const app = createApp(AddServerModal)
    app.provide(discoveryStateInjectionKey, {
        servers: [{ ip: '192.0.2.1', name: 'greenbox.local', lastSeen: 0, status: 'complete' }],
        loading: false, fallbackTriggered: false,
    })
    const modal = app.mount(root) as InstanceType<typeof AddServerModal>
    unmount = () => {
        app.unmount()
        root.remove()
    }
    modal.openForServer({ ip, shareName: 'storage' })
    await nextTick()
    function fill(selector: string, value: string) {
        const input = root.querySelector<HTMLInputElement>(selector)!
        input.value = value
        input.dispatchEvent(new Event('input'))
    }
    fill('input[type=password]', 'admin-pass')
    await nextTick()
    const submit = root.querySelector<HTMLButtonElement>('[data-tour=add-server-submit] .btn-primary')!
    return { root, fill, submit }
}

it('requires both SMB fields unless reuse is explicitly selected, and ignores outside clicks', async () => {
    const { root, fill, submit } = await open()
    expect(submit.disabled).toBe(true)
    fill('[placeholder=backupuser]', 'backup')
    await nextTick()
    expect(submit.disabled).toBe(true)
    fill('[placeholder="Enter SMB password"]', 'share-pass')
    await nextTick()
    expect(submit.disabled).toBe(false)
    ;(root.firstElementChild as HTMLElement).click()
    await nextTick()
    expect(root.contains(submit)).toBe(true)
})

it('uses the current admin login for Samba and shows when installation was skipped', async () => {
    const { root, fill, submit } = await open()
    fill('[placeholder=backupuser]', 'stale')
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
    fill('[placeholder=root]', 'admin')
    await nextTick()
    invoke.mockResolvedValue({ success: true, isAdmin: true, skipped: true })
    submit.click()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('backup:validate-smb-credentials', {
        host: '192.0.2.2', share: 'storage', username: 'admin', password: 'admin-pass',
    }))
    expect(root.textContent).toContain('already installed and up to date')
})

it('keeps non-admin SSH users on the form before setup', async () => {
    const { root, submit } = await open()
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
    await nextTick()
    invoke.mockResolvedValue({ success: true, isAdmin: false })
    submit.click()
    await vi.waitFor(() => expect(root.textContent).toMatch(/administrator access/i))
    expect(invoke).toHaveBeenCalledTimes(1)
})

it('blocks a saved login via discovery alias but allows a different user', async () => {
    const { root, fill, submit } = await open('GREENBOX.local')
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
    await nextTick()
    expect(root.textContent).toContain('already saved')
    expect(submit.disabled).toBe(true)
    fill('[placeholder=root]', 'other')
    await nextTick()
    expect(submit.disabled).toBe(false)
})

it('requires separate credentials after switching to backup only and does not save a missing share', async () => {
    const { root, fill } = await open()
    const click = (label: string) => Array.from(root.querySelectorAll('button'))
        .find(button => button.textContent?.includes(label))!.click()
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
    click('Back')
    await nextTick()
    click('Connect for Backup Only')
    await nextTick()
    const submit = root.querySelector<HTMLButtonElement>('[data-tour=add-server-submit] .btn-primary')!
    expect(submit.disabled).toBe(true)
    fill('[placeholder=backupuser]', 'backup')
    fill('[placeholder="Enter SMB password"]', 'share-pass')
    await nextTick()
    invoke.mockResolvedValue({ valid: false, reason: 'share' })
    submit.click()
    await vi.waitFor(() => expect(root.textContent).toContain('was not found'))
    expect(addServer).not.toHaveBeenCalled()
})
