<template>
    <div class="h-full flex flex-col min-h-0 overflow-hidden p-4 ui-texture-surface ui-texture-surface--soft">
        <!-- Tab bar + actions header -->
        <div class="flex flex-wrap items-center gap-3 mb-4 shrink-0">
            <!-- Left-aligned group -->
            <button class="btn btn-sm btn-secondary h-fit flex items-center gap-1.5 text-gray-500 hover:text-default shrink-0" @click="router.push({ name: 'dashboard' })">
                <ArrowLeftIcon class="w-4 h-4" />
                Dashboard
            </button>

            <div class="inline-flex rounded-lg border border-default overflow-hidden shrink-0" data-tour="tab-bar">
                <button class="px-3 sm:px-5 py-1.5 sm:py-2 text-sm font-medium flex items-center gap-2 transition-colors"
                    :class="activeTab === 'local' ? 'bg-accent text-default shadow-[inset_0_-2px_0_var(--btn-primary-bg)]' : 'bg-well hover:bg-accent text-muted'"
                    @click="activeTab = 'local'; remoteView = 'backups'">
                    <ComputerDesktopIcon class="w-4 h-4" />
                    Local Backups
                </button>
                <button class="px-3 sm:px-5 py-1.5 sm:py-2 text-sm font-medium border-l border-default flex items-center gap-2 transition-colors"
                    :class="activeTab === 'remote' ? 'bg-accent text-default shadow-[inset_0_-2px_0_var(--btn-primary-bg)]' : 'bg-well hover:bg-accent text-muted'"
                    @click="activeTab = 'remote'">
                    <GlobeAltIcon class="w-4 h-4" />
                    Remote Backups
                </button>
            </div>

            <!-- Remote: server dropdown + action buttons (left-aligned) -->
            <template v-if="activeTab === 'remote'">
                <div class="flex flex-wrap items-center gap-3 min-h-9" data-tour="remote-server-picker">
                    <select v-model="selectedIp" :title="selectedIp"
                        class="input-textlike border border-default rounded-lg px-3 py-1.5 text-sm min-w-0 max-w-full sm:max-w-56 truncate">
                        <option value="">Select Server…</option>
                        <optgroup v-if="favoriteServers.length" label="Favorites">
                            <option v-for="opt in favoriteServers" :key="'fav-' + opt.ip" :value="opt.ip">{{ opt.label }}</option>
                        </optgroup>
                        <optgroup label="Discovered">
                            <option v-for="opt in serversForDropdown" :key="opt.ip" :value="opt.ip">{{ opt.label }}</option>
                        </optgroup>
                    </select>
                    <button class="btn btn-sm btn-primary h-fit flex items-center gap-1.5" :disabled="!canConnect" @click="openLogin">
                        <LinkIcon class="w-4 h-4" />
                        Connect
                    </button>
                    <button class="btn btn-sm btn-danger h-fit flex items-center gap-1.5"
                        :class="currentServer || showRemoteTour ? '' : 'invisible pointer-events-none'"
                        :disabled="!currentServer"
                        @click="disconnect()">
                        <ArrowRightOnRectangleIcon class="w-4 h-4" />
                        Disconnect
                    </button>
                    <button class="btn btn-sm btn-secondary h-fit flex items-center gap-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                        :class="(activeCredId && currentServer) || showRemoteTour ? '' : 'invisible pointer-events-none'"
                        :disabled="!(activeCredId && currentServer)"
                        @click="forgetActive">
                        <TrashIcon class="w-4 h-4" />
                        Forget
                    </button>
                </div>
            </template>

            <!-- Spacer pushes right-side items to far right -->
            <div class="flex-1" />

            <!-- Right-aligned group -->
            <template v-if="activeTab === 'remote'">
                <div class="inline-flex rounded-lg border border-default overflow-hidden shrink-0"
                    :class="restoreConnected ? '' : 'opacity-50'" data-tour="remote-view-switcher">
                    <button class="px-3 py-1.5 text-sm font-medium flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed"
                        :class="remoteView === 'backups' ? 'bg-accent text-default shadow-[inset_0_-2px_0_var(--btn-primary-bg)]' : 'bg-well hover:bg-accent text-muted'"
                        :disabled="!restoreConnected" @click="remoteView = 'backups'">
                        <ClipboardDocumentListIcon class="w-4 h-4" />
                        Backups
                    </button>
                    <button class="px-3 py-1.5 text-sm font-medium border-l border-default flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed"
                        :class="remoteView === 'restore' ? 'bg-accent text-default shadow-[inset_0_-2px_0_var(--btn-primary-bg)]' : 'bg-well hover:bg-accent text-muted'"
                        :disabled="!restoreConnected" @click="remoteView = 'restore'">
                        <ArrowDownTrayIcon class="w-4 h-4" />
                        Restore
                    </button>
                    <button class="px-3 py-1.5 text-sm font-medium border-l border-default flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed"
                        :class="remoteView === 'snapshots' ? 'bg-accent text-default shadow-[inset_0_-2px_0_var(--btn-primary-bg)]' : 'bg-well hover:bg-accent text-muted'"
                        :disabled="!restoreConnected" @click="remoteView = 'snapshots'">
                        <CameraIcon class="w-4 h-4" />
                        Snapshots
                    </button>
                </div>
            </template>
            <template v-else>
                <button class="btn btn-sm btn-primary h-fit flex items-center gap-1.5" @click="newBackupTask" data-tour="new-backup">
                    <PlusIcon class="w-4 h-4" />
                    New Backup
                </button>
            </template>

            <button class="w-8 h-8 p-0 rounded-md bg-transparent inline-flex items-center justify-center text-gray-500 hover:text-default hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors" title="Settings" @click="openSettingsModal()" data-tour="settings-btn">
                <Cog6ToothIcon class="w-5 h-5" />
            </button>
        </div>

        <!-- LOCAL tab content -->
        <div v-if="activeTab === 'local'" class="flex-1 min-h-0 flex flex-col">
            <div class="flex-1 min-h-0 bg-well rounded-lg border border-default overflow-hidden bg-default">
                <BackUpListView ref="backUpListRef" class="h-full"
                    :selectedCount="selectedBackUpTasks.length"
                    :runningTaskIds="runningTaskIds"
                    @backUpTaskSelected="handleBackUpTaskSelected"
                    @run="runSelected"
                    @stop="stopSelected"
                    @stopped="handleTasksStopped"
                    @view="viewSelected"
                    @edit="editSelected"
                    @viewLog="viewSelectedLog"
                    @delete="deleteSelectedTasks" />
            </div>

            <!-- Bottom progress panel (visible while any backup is in progress) -->
            <div v-if="runningTaskCount > 0"
                class="mt-3 bg-accent rounded-lg border border-default shrink-0 flex flex-col">
                <div class="px-3 pt-3 pb-1.5 text-xs font-semibold text-muted uppercase tracking-wide">
                    {{ runningTaskCount }} backup{{ runningTaskCount > 1 ? 's' : '' }} in progress
                </div>
                <div class="overflow-y-auto max-h-[220px] px-3 pb-3 space-y-2">
                    <div v-for="(info, uuid) in taskProgressMap" :key="uuid"
                        class="flex items-center gap-3 py-1.5">
                        <span class="text-sm font-medium text-default truncate min-w-[120px] max-w-[240px]"
                            :title="info.name">{{ info.name }}</span>
                        <div class="flex-1 min-w-0">
                        <div class="h-2.5 bg-default rounded-full overflow-hidden">
                            <div v-if="info.percent != null"
                                class="h-full bg-primary rounded-full transition-all duration-300"
                                :style="{ width: info.percent + '%' }" />
                            <div v-else
                                class="h-full bg-primary/40 rounded-full animate-indeterminate-bar" />
                        </div>
                        <div v-if="info.percent != null && info.message.startsWith('≈')"
                            class="mt-1 text-xs text-muted tabular-nums">{{ info.message }}</div>
                        </div>
                        <span class="text-sm text-muted whitespace-nowrap min-w-[80px] text-right">
                            {{ info.percent != null ? info.percent + '%' : info.message || 'Working…' }}
                        </span>
                        <button class="text-muted hover:text-default ml-1 shrink-0" title="Dismiss"
                            @click="removeFinishedTask(uuid as string)">
                            <XMarkIcon class="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <!-- REMOTE tab content -->
        <!-- v-show, not v-if: tearing the Cockpit <webview> guest down and re-attaching it on
             every tab toggle destabilises Electron and forces a fresh Cockpit login each time. -->
        <div v-show="activeTab === 'remote'" class="flex-1 min-h-0 bg-well rounded-lg border border-default overflow-hidden">
            <!-- Restore view (toggled via Restore button) -->
            <RestoreBrowser v-if="remoteView === 'restore' && restoreConnected && restoreUsername"
                :serverIp="selectedIp" :username="restoreUsername" />

            <!-- Snapshot manager (toggled via Snapshots button) -->
            <SnapshotManager v-else-if="remoteView === 'snapshots' && restoreConnected && restoreUsername"
                :serverIp="selectedIp" :username="restoreUsername" />

            <!-- Scheduler webview (default remote view) -->
            <div v-else-if="currentServer && remoteView === 'backups'" class="h-full" data-tour="scheduler-live">
                <CockpitWebview :key="currentServer.ip" ref="cockpitRef" routePath="/scheduler" hash="simple"
                    wrapperClass="h-full overflow-hidden" heightClass="h-full" :openDevtoolsInDev="true"
                    :requireAdmin="false" />
            </div>

            <!-- Scheduler mockup shown during the remote tour when not connected -->
            <div v-else-if="showRemoteTour" class="relative h-full" data-tour="scheduler-preview">
                <SchedulerMockup class="h-full" />
            </div>

            <div v-else class="h-full flex flex-col items-center justify-center text-muted gap-4">
                <GlobeAltIcon class="w-12 h-12 opacity-30" />
                <p>Select a server above to view remote backups.</p>
            </div>
        </div>
    </div>

    <ServerLoginModal :open="loginOpen" :host="selectedIp || null" :displayName="selectedOptionLabel"
        :presetUsername="prefillUsername" :requirePassword="true" @cancel="closeLogin" @submit="onLoginSubmit" />
</template>

<script setup lang="ts">
import { BackUpTask, IPCRouter } from '@45drives/houston-common-lib';
import CockpitWebview from '../../components/CockpitWebview.vue';
import { useTourManager, type TourStep } from '../../composables/useTourManager';
import SchedulerMockup from '../../components/SchedulerMockup.vue';
import RestoreBrowser from './RestoreBrowser.vue';
import SnapshotManager from './SnapshotManager.vue';
import ServerLoginModal from './ServerLoginModal.vue';
import BackUpListView from './BackUpListView.vue';
import { useServerCredentials } from '../../composables/useServerCredentials';
import { computed, inject, Ref, ref, watch, onMounted } from 'vue';
import { currentServerInjectionKey, discoveryStateInjectionKey, reviewBackUpSetupKey } from '../../keys/injection-keys';
import { useRouter } from 'vue-router';
import { useHeader } from '../../composables/useHeader';
import { useLogModal } from '../../composables/useLogModal';
import { useSettingsModal } from '../../composables/useSettingsModal';
import { DiscoveryState, type Server as ServerType } from '../../types';
import { useSettings } from '../../composables/useSettings';
import { useOnboarding } from '../../composables/useOnboarding';
import { useBackupProgress } from '../../composables/useBackupProgress';
import {
    ComputerDesktopIcon, GlobeAltIcon, PlusIcon,
    ArrowLeftIcon, ArrowDownTrayIcon, Cog6ToothIcon, XMarkIcon,
    LinkIcon, ArrowRightOnRectangleIcon, TrashIcon, CameraIcon,
    ClipboardDocumentListIcon,
} from '@heroicons/vue/24/outline';

useHeader('Backup Manager');

const emit = defineEmits<{
    openWizard: [];
}>();

const { setCredentials } = useServerCredentials();
const { openLogModal } = useLogModal();
const { openSettingsModal } = useSettingsModal();
const reviewBackup = inject(reviewBackUpSetupKey);
const router = useRouter();
const selectedBackUpTasks = ref<BackUpTask[]>([]);
const activeTab = ref<'local' | 'remote'>('local');
const { settings } = useSettings();
const { onboarding, markDone } = useOnboarding();
const { requestTour, activeTour } = useTourManager();
const showRemoteTour = computed(() => activeTour.value?.id === 'remote-backups');

// ── Guided tour ──────────────────────────────────────────────────────────

const managerTourSteps: TourStep[] = [
    {
        target: '[data-tour="tab-bar"]',
        message: 'Switch between Local and Remote backup views here.\n\nLocal backups are scheduled tasks that run on this computer.\nRemote backups let you connect to your storage server to manage backups there.',
    },
    {
        target: '[data-tour="new-backup"]',
        message: 'Click here to create a new backup task.\n\nYou\'ll choose which folders to back up, pick a schedule, and enter your server login details.',
    },
    {
        target: '[data-tour="settings-btn"]',
        message: 'Open Settings to configure server connections, display preferences, and more.',
    },
    {
        target: '[data-tour="backup-table"]',
        message: 'This is your backup task list.\n\nClick on a row to select it. You can select multiple tasks using the checkboxes.',
    },
    {
        target: '[data-tour="run-now"]',
        message: 'Run a backup immediately.\n\nThese action buttons appear when you select one or more tasks from the list. Click Run Now to trigger a backup right away instead of waiting for the schedule.\n\nWhile a task is copying, Run Now becomes Stop Run. If your selection mixes running and idle tasks you get both buttons, each showing how many tasks it affects. Stopping keeps whatever has already been copied and the next run picks up where it left off, so the task is recorded as cancelled rather than failed.',
    },
    {
        target: '[data-tour="view-restore"]',
        message: 'View the files in a backup and restore individual files or entire backups.\n\nSelect tasks from the list to enable this button.',
    },
    {
        target: '[data-tour="edit-btn"]',
        message: 'Edit a task\'s name, source folder, schedule, or credentials.\n\nThis button is enabled when exactly one task is selected.',
    },
];

onMounted(() => {
    if (!onboarding.value.backupManagerTourDone) {
        setTimeout(() => {
            requestTour('backup-manager', managerTourSteps, async () => {
                await markDone('backupManagerTourDone');
                await markDone('backupListTourDone');
            });
        }, 500);
    }
});

// ── Remote backups tab tour ──────────────────────────────────────────────

// The scheduler mockup only renders while disconnected — once a server is connected
// the live webview takes its place and none of the mockup's tour anchors exist.
function buildRemoteTourSteps(): TourStep[] {
    const connected = !!currentServer?.value;

    const schedulerSteps: TourStep[] = connected
        ? [
            {
                target: '[data-tour="scheduler-live"]',
                message: 'This is the Remote Backup Scheduler running on the connected server — its backup tasks are listed here, and you can create new ones, run them on demand, view logs, and watch progress.',
                placement: 'top',
            },
            {
                target: '[data-tour="scheduler-live"]',
                message: 'New Backup creates a task that runs on the server itself. Leave the target server blank to copy within the same machine, or point it at another server to replicate off the box entirely.\n\nThe VPN Tunnel button pairs this server with one at another site over WireGuard — after that the remote server behaves like any local target. Tunnels can also be managed from Server Management \u2192 Network.',
                placement: 'top',
            },
        ]
        : [
            {
                target: '[data-tour="scheduler-preview"]',
                message: 'Here\'s a preview of the Remote Backup Scheduler.\n\nOnce connected, you\'ll see your server\'s backup tasks listed in a table — create new tasks, run them on demand, view logs, and monitor progress.',
                placement: 'top',
            },
            {
                target: '[data-tour="scheduler-new-btn"]',
                message: 'New Backup creates a task that runs on the server itself.\n\nLeave the target server blank to copy within the same machine, or point it at another server to replicate off the box entirely. ZFS Replication sends only what changed since the last run; File Copy works with any destination.',
                placement: 'top',
            },
            {
                target: '[data-tour="scheduler-vpn-btn"]',
                message: 'External backups \u2014 to a server at another site \u2014 run over a WireShield VPN tunnel.\n\nThe VPN Tunnel button pairs the two servers: one side creates a short-lived code, the other enters it, and a WireGuard link comes up between them. After that the remote server behaves like any local target, so you just pick it as the destination and schedule the task normally.\n\nTunnels can also be created and managed from Server Management \u2192 Network, and every tunnel shows up on the backup topology map.',
                placement: 'top',
            },
        ];

    return [
        {
            target: '[data-tour="remote-server-picker"]',
            message: 'Select a storage server from your discovered servers or favorites, then click Connect to log in.\n\nOnce connected, you can view and manage the server\'s backup tasks.',
        },
        ...schedulerSteps,
        {
            target: '[data-tour="remote-view-switcher"]',
            message: 'Switch between the three remote views here.\n\nBackups shows the server\'s scheduled tasks, Restore opens the browser for recovering files from server-to-server or cloud backups, and Snapshots creates, browses, rolls back, or deletes ZFS snapshots.\n\nClick Backups any time to return to the task list \u2014 the Dashboard button on the far left leaves the Backup Manager entirely.',
        },
    ];
}

watch(activeTab, (tab) => {
    if (tab === 'remote' && !onboarding.value.remoteBackupsTourDone) {
        setTimeout(() => {
            requestTour('remote-backups', buildRemoteTourSteps(), () => markDone('remoteBackupsTourDone'));
        }, 400);
    }
});

// ── Restore/Snapshot view state (within Remote tab) ────────────────────────
const remoteView = ref<'backups' | 'restore' | 'snapshots'>('backups');
const restoreConnected = ref(false);
const restoreUsername = ref('');

async function disconnect() {
    const ip = selectedIp.value || currentServer?.value?.ip || '';
    // Grab the webview before the state reset unmounts it, and start the Cockpit
    // teardown now — it hides itself synchronously so its login page can't flash in.
    const cockpit = cockpitRef.value;
    const teardown = cockpit
        ? cockpit.logoutFromCurrentServer()
        : ip
            // Restore/Snapshot view was open, so the webview is already unmounted —
            // drop the Cockpit session directly instead.
            ? window.electron?.ipcRenderer.invoke('session:clear-origin', `https://${ip}:9090`)
            : undefined;

    // All in one tick so the webview is never re-mounted mid-teardown.
    restoreConnected.value = false;
    restoreUsername.value = '';
    remoteView.value = 'backups';
    if (currentServer) currentServer.value = null;
    selectedIp.value = '';

    try { await teardown; } catch { /* teardown is best-effort */ }
}

const handleBackUpTaskSelected = (tasks: BackUpTask[]) => {
    selectedBackUpTasks.value = tasks;
    if (reviewBackup) reviewBackup.tasks = tasks;
};

const backUpListRef = ref<InstanceType<typeof BackUpListView> | null>(null);

const currentServer = inject<Ref<ServerType | null>>(currentServerInjectionKey, ref<ServerType | null>(null))
const discoveryState = inject<DiscoveryState>(discoveryStateInjectionKey)!
const selectedIp = ref<string>('')
const serversForDropdown = computed(() => {
    const fmt = settings.value?.serverDisplayFormat ?? 'both';
    // Use unified list: stored servers + discovered-only servers
    // Exclude favorites (they have their own optgroup)
    const favHosts = new Set(savedServers.value.filter(s => s.favorite).map(s => s.host));
    return unifiedServers.value
        .filter(s => !favHosts.has(s.host))
        .map(s => {
            const hasName = s.name && s.name !== s.host;
            let label: string;
            if (fmt === 'ip') label = s.host;
            else if (fmt === 'hostname' && hasName) label = s.name!;
            else label = hasName ? `${s.name} (${s.host})` : s.host;
            return { ip: s.host, label };
        });
})

const cockpitRef = ref<InstanceType<typeof CockpitWebview> | null>(null);

import { useServers, type StoredServer } from '../../composables/useServers';
const { servers: unifiedServers, savedServers, refresh: refreshUnifiedServers } = useServers();
const activeCredId = ref<string | null>(null);

const loginOpen = ref(false);
const prefillUsername = ref<string | null>(null);

const selectedOptionLabel = computed(() => {
    const ip = selectedIp.value;
    if (!ip) return '';
    const fav = savedServers.value.find(s => s.host === ip && s.favorite);
    if (fav) return `${fav.name || ip} (${fav.username})`;
    const disc = serversForDropdown.value.find(o => o.ip === ip);
    return disc?.label || ip;
});

// Connect is only meaningful for a server we are not already connected to.
const canConnect = computed(() => !!selectedIp.value && currentServer?.value?.ip !== selectedIp.value);

const favoriteServers = computed(() => {
    const fmt = settings.value?.serverDisplayFormat ?? 'both';
    return savedServers.value
        .filter(s => s.favorite)
        .map(s => {
            let label: string;
            if (fmt === 'ip') label = `${s.host} (${s.username})`;
            else if (fmt === 'hostname' && s.name) label = `${s.name} (${s.username})`;
            else label = `${s.name || s.host} (${s.username})`;
            return { ip: s.host, label };
        });
});

async function loadSavedServers() {
    await refreshUnifiedServers();
}
onMounted(async () => {
    await loadSavedServers();
    // Restore dropdown selection if already connected (e.g. navigating back to this view)
    if (currentServer?.value?.ip && !selectedIp.value) {
        selectedIp.value = currentServer.value.ip;
    }
});

async function onSettingsSaved() {
    // Reload server list in case names/favorites changed
    await loadSavedServers();
}

function openLogin() {
    maybeAutoConnect(true);
}

function closeLogin() {
    loginOpen.value = false;
}

function sendCredsToWebview(ip: string, username: string, password: string) {
    // Populate in-memory store so CockpitWebview can hydrate on mount
    // (the IPC relay is async and may arrive after the component mounts).
    setCredentials(ip, username, password);
    window.electron?.ipcRenderer.send('store-manual-creds', { ip, username, password });
}

/**
 * Discovery does not always have the selected host — a saved favourite on another subnet
 * never shows up there. Without a server object the remote panel stays on its empty state,
 * so Connect looks like it did nothing.
 */
function resolveServer(ip: string): ServerType {
    const discovered = discoveryState.servers.find(s => s.ip === ip);
    if (discovered) return discovered;
    const stored = unifiedServers.value.find(s => s.host === ip);
    return {
        ip,
        name: stored?.name || stored?.hostname || ip,
        lastSeen: Date.now(),
        status: 'unknown',
        shareName: stored?.shareName || undefined,
        serverName: stored?.name || undefined,
        manuallyAdded: true,
    };
}

async function onLoginSubmit({ username, password, remember }:
    { username: string; password: string; remember: boolean }) {
    const ip = selectedIp.value!;
    if (remember) {
        // Determine share name from discovery if available
        const disc = discoveryState.servers.find(s => s.ip === ip);
        const shareName = disc?.shareName || '';
        const res = await window.electron?.ipcRenderer.invoke('servers:add', {
            host: ip, shareName, username, password, favorite: true,
        });
        activeCredId.value = res?.id ?? null;
        await refreshUnifiedServers();
    }
    // For the remote tab, send creds to webview for cockpit login
    if (activeTab.value === 'remote') {
        sendCredsToWebview(ip, username, password);
        // Also enable restore (lives inside remote tab)
        restoreUsername.value = username;
        restoreConnected.value = true;
    }
    if (currentServer) currentServer.value = resolveServer(ip);
    prefillUsername.value = null;
    loginOpen.value = false;
    if (activeCredId.value) window.electron?.ipcRenderer.invoke('servers:touch', activeCredId.value);
}

async function forgetActive() {
    if (!activeCredId.value) return;
    await window.electron?.ipcRenderer.invoke('servers:remove', activeCredId.value);
    activeCredId.value = null;
    await loadSavedServers();
    await disconnect();
}

async function maybeAutoConnect(forceModalIfNoSaved = false) {
    const ip = selectedIp.value;
    if (!ip) return;
    const saved = await window.electron?.ipcRenderer.invoke('cred:get-for', ip);
    if (saved?.username && saved?.password) {
        activeCredId.value = saved.id;
        if (activeTab.value === 'remote') {
            sendCredsToWebview(ip, saved.username, saved.password);
            restoreUsername.value = saved.username;
            restoreConnected.value = true;
        }
        if (currentServer) currentServer.value = resolveServer(ip);
        return;
    }
    prefillUsername.value = null;
    if (forceModalIfNoSaved) loginOpen.value = true;
}

watch(selectedIp, async (ip) => {
    activeCredId.value = null;
    restoreConnected.value = false;
    restoreUsername.value = '';
    remoteView.value = 'backups';
    if (!ip) return;
    const fav = savedServers.value.find(s => s.host === ip && s.favorite);
    const alreadyConnected = currentServer?.value?.ip === ip;
    if ((fav && settings.value?.autoConnectFavorites !== false) || alreadyConnected) {
        const saved = await window.electron?.ipcRenderer.invoke('cred:get-for', ip);
        if (saved?.username && saved?.password) {
            activeCredId.value = saved.id;
            restoreUsername.value = saved.username;
            restoreConnected.value = true;
            if (activeTab.value === 'remote') {
                sendCredsToWebview(ip, saved.username, saved.password);
            }
            if (currentServer) currentServer.value = resolveServer(ip);
            return;
        }
    }
});

watch(serversForDropdown, (list) => {
    // Check both dropdown lists (favorites + main)
    const allIps = [...list.map(x => x.ip), ...favoriteServers.value.map(x => x.ip)]
    if (!allIps.length || (selectedIp.value && !allIps.includes(selectedIp.value))) {
        selectedIp.value = ''
        if (currentServer) currentServer.value = null
    }
}, { immediate: true })

function newBackupTask() {
    emit('openWizard');
}

const deleteSelectedTasks = () => {
    // Clear progress entries for tasks being deleted
    for (const t of selectedBackUpTasks.value) {
        removeFinishedTask(t.uuid);
    }
    backUpListRef.value?.deleteSelectedTasks?.();
};

async function runSelected(tasks: BackUpTask[]) {
    if (tasks.length === 0) return;
    beginTasks(tasks);
    try {
        await backUpListRef.value?.runSelectedNow?.(tasks);
    } catch {
        stopRunningUi();
    }
}

function stopSelected(tasks: BackUpTask[]) {
    backUpListRef.value?.stopSelectedNow?.(tasks);
}

/** The backend confirms with a "cancelled" notification, but drop the bars right away so
 * the panel does not sit at its last percentage while the kill lands. */
function handleTasksStopped(uuids: string[]) {
    for (const uuid of uuids) removeFinishedTask(uuid);
}

function editSelected() {
    backUpListRef.value?.editSelectedSchedules?.();
}

function viewSelected() {
    const ids = selectedBackUpTasks.value.map(t => t.uuid).join(',');
    router.push({ name: 'view-selected-backups', query: { ids } });
}

function viewSelectedLog() {
    if (selectedBackUpTasks.value.length < 1) return;
    const tasks = selectedBackUpTasks.value.map(t => ({
        uuid: t.uuid,
        description: t.description || t.target || t.uuid,
        serverIp: t.host,
    }));
    openLogModal(tasks);
}

const {
    runningTaskIds,
    taskProgressMap,
    runningTaskCount,
    beginTasks,
    stopRunningUi,
    removeFinishedTask,
    setTaskNameResolver,
} = useBackupProgress();

setTaskNameResolver((uuid) => backUpListRef.value?.getTaskName?.(uuid));

// Notification and running-uuid reconciliation is handled inside useBackupProgress.

function refreshBackups() {
    backUpListRef.value?.fetchBackupTasks();
}

defineExpose({ refreshBackups });
</script>
