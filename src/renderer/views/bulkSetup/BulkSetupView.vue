<template>
  <div ref="scrollArea" :inert="tourActive" class="relative h-full overflow-y-auto ui-texture-surface ui-texture-surface--soft">
    <button @click="router.push({ name: 'dashboard' })"
      class="btn bg-success h-fit px-4 py-2 text-sm block ml-6 mt-6 min-[1380px]:absolute min-[1380px]:left-0 min-[1380px]:top-0">
      Back to Dashboard
    </button>
    <div class="max-w-5xl mx-auto px-6 py-6 space-y-5">

      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-default flex items-center gap-2">
            Bulk Server Setup
            <CommanderToolTip :message="`Bulk Setup deploys a whole batch of servers in one pass instead of running the single-server wizard over and over.

Add a row per server, or import a template you saved earlier. Every row must pass Connect &amp; Probe first — that verifies SSH access and reads the drives, so a bad password never fails a batch halfway through.

Each server picks its own mode. Simple needs only a hostname and share name and lays out sensible ZFS pools for you. Custom gives full control over pools, datasets, users, groups, and Samba shares.

Parallel mode sets every server up at once. Anything that fails can be retried on its own without re-running the batch.`" />
          </h1>
          <p class="text-sm text-muted mt-0.5">Configure and deploy multiple servers at once.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2" data-tour="bulk-templates">
          <button @click="showTemplateExample = true" class="btn btn-secondary text-sm h-fit px-3 py-2">
            View Example Template
          </button>
          <button @click="onImportTemplate" class="btn btn-secondary text-sm h-fit px-3 py-2">
            Import Template
          </button>
          <button v-if="visibleServers.length > 0" @click="onExportTemplate" class="btn btn-secondary text-sm h-fit px-3 py-2">
            Export Template
          </button>
        </div>
      </div>

      <!-- Global defaults -->
      <div v-if="visibleServers.length > 1"
        class="card-refined rounded-lg px-4 py-3" data-tour="bulk-defaults">
        <div class="flex items-center gap-3 mb-2">
          <h2 class="text-sm font-semibold text-default">Global Defaults</h2>
          <span class="text-xs text-muted">(Overwrites every server in the batch; blank fields are left untouched)</span>
        </div>
        <div class="grid grid-cols-4 gap-3">
          <div>
            <label class="text-xs font-medium text-muted mb-1 block">SSH Username</label>
            <input v-model="globalDefaults.username" type="text" placeholder="root"
              class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <div>
            <label class="text-xs font-medium text-muted mb-1 block">SSH Password</label>
            <div class="relative">
              <input v-model="globalDefaults.password" :type="showGlobalSshPass ? 'text' : 'password'" placeholder="Shared password"
                class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm pr-8"
                :disabled="globalDefaults.authMethod === 'key'" />
              <button type="button" @click="showGlobalSshPass = !showGlobalSshPass"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-muted">
                <EyeIcon v-if="!showGlobalSshPass" class="w-4 h-4" />
                <EyeSlashIcon v-else class="w-4 h-4" />
              </button>
            </div>
          </div>
          <div>
            <label class="text-xs font-medium text-muted mb-1 block">SMB Username</label>
            <input v-model="globalDefaults.smbUser" type="text" placeholder="user"
              class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <div>
            <label class="text-xs font-medium text-muted mb-1 block">SMB Password</label>
            <div class="relative">
              <input v-model="globalDefaults.smbPass" :type="showGlobalSmbPass ? 'text' : 'password'" placeholder="Shared SMB pass"
                class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm pr-8" />
              <button type="button" @click="showGlobalSmbPass = !showGlobalSmbPass"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-muted">
                <EyeIcon v-if="!showGlobalSmbPass" class="w-4 h-4" />
                <EyeSlashIcon v-else class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        <!-- Advanced: SSH Key (global) -->
        <details class="text-xs mt-2">
          <summary class="cursor-pointer text-muted hover:text-default select-none font-medium">Advanced: Use SSH Key</summary>
          <div class="mt-2 space-y-2 pl-2 border-l-2 border-neutral-200 dark:border-neutral-700">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" :checked="globalDefaults.authMethod === 'key'"
                @change="globalDefaults.authMethod = ($event.target as HTMLInputElement).checked ? 'key' : 'password'"
                class="rounded border-neutral-400 dark:border-neutral-500 text-blue-500 focus:ring-blue-500" />
              <span class="text-xs text-default">Authenticate with SSH private key instead of password</span>
            </label>
            <div v-if="globalDefaults.authMethod === 'key'" class="space-y-2">
              <div class="flex items-center gap-2">
                <input v-model="globalDefaults.sshKeyPath" type="text" placeholder="/path/to/id_rsa" readonly
                  class="flex-1 input-textlike rounded-lg px-3 py-1.5 text-sm bg-neutral-50 dark:bg-neutral-800 max-w-sm" />
                <button type="button" @click="browseGlobalSshKey"
                  class="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-600 hover:bg-hover transition-colors">
                  Browse…
                </button>
              </div>
              <div>
                <label class="text-xs text-muted mb-1 block">Key Passphrase (optional)</label>
                <div class="relative max-w-xs">
                  <input v-model="globalDefaults.sshPassphrase" :type="showGlobalPassphrase ? 'text' : 'password'" placeholder="Leave empty if none"
                    class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm pr-8" />
                  <button type="button" @click="showGlobalPassphrase = !showGlobalPassphrase"
                    class="absolute right-2 top-1/2 -translate-y-1/2 text-muted">
                    <EyeIcon v-if="!showGlobalPassphrase" class="w-4 h-4" />
                    <EyeSlashIcon v-else class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </details>
        <label class="mt-2 flex items-center gap-2 cursor-pointer w-fit">
          <input type="checkbox" v-model="globalDefaults.wipeDrives"
            class="rounded border-neutral-400 dark:border-neutral-500 text-red-500 focus:ring-red-500" />
          <span class="text-xs font-medium" :class="globalDefaults.wipeDrives ? 'text-red-600 dark:text-red-400' : 'text-muted'">
            Quick-wipe drives that carry old partitions or signatures
          </span>
        </label>
        <div class="mt-3 max-w-md">
          <label class="text-xs font-medium text-muted mb-1 block">Snapshot History</label>
          <select v-model="globalDefaults.snapshotPolicy"
            class="w-full input-textlike rounded-lg px-3 py-1.5 text-sm">
            <option v-for="opt in SNAPSHOT_POLICY_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }} — {{ opt.detail }}
            </option>
          </select>
          <p class="text-xs text-muted mt-1">
            Point-in-time copies kept on the server so a deleted or overwritten file can be recovered.
          </p>
        </div>
        <button @click="onApplyDefaults" class="mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline">
          Apply to all servers
        </button>
      </div>

      <!-- Server list -->
      <div class="space-y-3">
        <BulkServerCard
          v-for="(srv, i) in visibleServers"
          :key="srv.id"
          :server="srv"
          :index="i"
          :isRunning="isRunning"
          :isProbing="probingServers.has(srv.id)"
          :discoveredServers="discoveryState.servers"
          @remove="removeServer(i)"
          @retry="retryServer($event)"
          @connectAndProbe="onConnectAndProbe($event)"
        />
      </div>

      <!-- Add server button -->
      <button @click="addServer()" :disabled="isRunning" data-tour="bulk-add"
        class="w-full py-3 rounded-lg border-2 border-dashed border-neutral-300 dark:border-neutral-600 text-sm font-medium text-muted hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors disabled:opacity-50">
        + Add Server
      </button>

      <!-- Deploy blocked banner -->
      <div v-if="deployBlockReasons.length"
        class="rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20 px-4 py-3">
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1">
            <p class="text-sm font-semibold text-red-700 dark:text-red-300">Deploy blocked</p>
            <ul class="text-xs text-red-600 dark:text-red-400 space-y-0.5">
              <li v-for="reason in deployBlockReasons" :key="reason">• {{ reason }}</li>
            </ul>
          </div>
          <button @click="deployFailure = []" class="text-red-500 hover:text-red-700 text-sm leading-none">✕</button>
        </div>
      </div>

      <!-- Servers skipped by the current deploy -->
      <div v-if="deploySkipWarnings.length"
        class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1">
            <p class="text-sm font-semibold text-amber-700 dark:text-amber-300">
              Skipping {{ deploySkipWarnings.length }} server{{ deploySkipWarnings.length > 1 ? 's' : '' }} — the rest will still deploy
            </p>
            <ul class="text-xs text-amber-700 dark:text-amber-400 space-y-0.5">
              <li v-for="reason in deploySkipWarnings" :key="reason">• {{ reason }}</li>
            </ul>
            <p class="text-xs text-amber-600 dark:text-amber-400/80">
              Fix the problem on those cards and use Retry Failed when the batch finishes.
            </p>
          </div>
          <button @click="deploySkipWarnings = []" class="text-amber-500 hover:text-amber-700 text-sm leading-none">✕</button>
        </div>
      </div>

      <!-- Action bar -->
      <div v-if="visibleServers.length > 0"
        class="sticky bottom-0 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-sm border-t border-neutral-200 dark:border-neutral-700 -mx-6 px-6 py-4 flex items-center justify-between"
        data-tour="bulk-actions">
        <div class="flex items-center gap-3 text-sm">
          <span class="text-default font-medium">{{ visibleServers.length }} server{{ visibleServers.length > 1 ? 's' : '' }}</span>
          <span v-if="!isRunning && !isComplete && !allProbed" class="text-amber-600 dark:text-amber-400 text-xs">
            {{ deployableCount > 0
              ? `(${skippedCount} not ready — will be skipped)`
              : '(probe all servers before deploying)' }}
          </span>
          <span v-if="completedServers > 0" class="text-green-600 dark:text-green-400 font-medium">✓ {{ completedServers }} done</span>
          <span v-if="failedServers > 0" class="text-red-600 dark:text-red-400 font-medium">✗ {{ failedServers }} failed</span>
          <span v-if="isRunning && currentServerLabel" class="text-blue-600 dark:text-blue-400 animate-pulse">
            ⟳ {{ currentServerLabel }}
          </span>
        </div>

        <div class="flex items-center gap-3">

          <!-- Parallel toggle -->
          <label v-if="!isComplete" class="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" v-model="parallel" :disabled="isRunning" class="rounded" />
            Parallel mode
          </label>

          <button v-if="!isRunning && !isComplete" data-tour="bulk-probe-all" @click="onProbeAll" :disabled="allProbed || isProbingAll"
            class="btn btn-secondary h-fit px-4 py-2 text-sm font-medium"
            :class="allProbed ? 'text-green-600 dark:text-green-400' : ''">
            <span v-if="isProbingAll" class="inline-flex items-center gap-1">
              <span class="inline-block w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              Probing...
            </span>
            <span v-else-if="allProbed">✓ All Connected</span>
            <span v-else>Connect &amp; Probe All</span>
          </button>

          <button v-if="!isRunning && !isComplete" data-tour="bulk-deploy" @click="onDeploy"
            class="btn btn-primary h-fit px-6 py-2 text-sm font-semibold">
            {{ deployableCount > 0 && skippedCount > 0 ? `Deploy ${deployableCount} of ${totalServers}` : 'Deploy All' }}
          </button>

          <button v-if="isRunning" @click="onCancel"
            class="btn btn-secondary h-fit px-4 py-2 text-sm text-red-600">
            Cancel
          </button>

          <!-- Post-complete actions -->
          <button v-if="isComplete && failedServers > 0" @click="onRetryFailed"
            class="btn btn-secondary h-fit px-4 py-2 text-sm text-amber-600">
            Retry Failed
          </button>
          <button v-if="isComplete" @click="onReset"
            class="btn btn-secondary h-fit px-4 py-2 text-sm">
            New Batch
          </button>
        </div>
      </div>

      <!-- Completion Summary -->
      <div v-if="isComplete"
        class="bg-default rounded-lg border px-5 py-4 space-y-3"
        :class="failedServers > 0 ? 'border-amber-300 dark:border-amber-700' : 'border-green-300 dark:border-green-700'">
        <div class="flex items-center gap-3">
          <span v-if="failedServers === 0" class="text-2xl">✅</span>
          <span v-else class="text-2xl">⚠️</span>
          <div>
            <h2 class="text-lg font-bold text-default">
              {{ failedServers === 0 ? 'All Servers Setup Successfully' : 'Setup Completed with Errors' }}
            </h2>
            <p class="text-sm text-muted">
              {{ completedServers }}/{{ totalServers }} succeeded
              <span v-if="totalDuration"> · Total time: {{ totalDuration }}</span>
            </p>
          </div>
        </div>

        <!-- Per-server results -->
        <div class="grid gap-2 mt-3">
          <div v-for="srv in servers" :key="srv.id"
            class="flex items-center gap-3 px-3 py-2 rounded text-sm"
            :class="srv.result?.success ? 'bg-green-50 dark:bg-green-900/10' : 'bg-red-50 dark:bg-red-900/10'">
            <span :class="srv.result?.success ? 'text-green-600' : 'text-red-600'">
              {{ srv.result?.success ? '✓' : '✗' }}
            </span>
            <span class="font-medium text-default">{{ srv.serverName || srv.host }}</span>
            <span class="text-muted font-mono text-xs">{{ srv.host }}</span>
            <span v-if="srv.result?.success && srv.result?.durationMs" class="text-xs text-muted ml-auto">
              {{ formatDuration(srv.result.durationMs) }}
            </span>
            <span v-if="srv.result?.error" class="text-xs text-red-600 dark:text-red-400 ml-auto truncate max-w-xs"
              :title="srv.result.error">
              {{ srv.result.error }}
            </span>
          </div>
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="visibleServers.length === 0" class="text-center py-16">
        <ServerIcon class="w-12 h-12 text-neutral-300 dark:text-neutral-600 mx-auto mb-3" />
        <p class="text-muted">No servers added yet.</p>
        <p class="text-sm text-neutral-400 dark:text-neutral-500 mt-1">Add servers manually, or import a template to get started.</p>
      </div>

    </div>

    <!-- Deploy confirmation modal -->
    <BulkDeployConfirmModal
      v-if="showConfirmModal"
      :servers="confirmServers"
      @confirm="onConfirmDeploy"
      @cancel="showConfirmModal = false"
    />

    <BulkTemplateExampleModal v-if="showTemplateExample" @close="showTemplateExample = false" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ServerIcon, EyeIcon, EyeSlashIcon } from '@heroicons/vue/24/outline';
import { CommanderToolTip } from '../../components/commander';
import { useHeader } from '../../composables/useHeader';
import { useServerDiscovery } from '../../composables/useServerDiscovery';
import { createBulkServer, useBulkSetup, type BulkServerState } from '../../composables/useBulkSetup';
import { useOnboarding } from '../../composables/useOnboarding';
import { useSettings } from '../../composables/useSettings';
import { useSettingsModal } from '../../composables/useSettingsModal';
import { useTourManager, type TourStep } from '../../composables/useTourManager';
import BulkServerCard from './BulkServerCard.vue';
import BulkDeployConfirmModal from './BulkDeployConfirmModal.vue';
import BulkTemplateExampleModal from './BulkTemplateExampleModal.vue';
import { SNAPSHOT_POLICY_OPTIONS, DEFAULT_SNAPSHOT_POLICY, type SnapshotPolicyName } from '../../../shared/bulkSetupTypes';

useHeader('Bulk Server Setup');

const router = useRouter();
const { discoveryState } = useServerDiscovery();

const showTemplateExample = ref(false);

const {
  servers,
  isRunning,
  isComplete,
  totalServers,
  completedServers,
  failedServers,
  readyServers,
  notReadyServers,
  blockReasons,
  blockingReason,
  addServer,
  removeServer,
  applyGlobalDefaults,
  connectAndProbe,
  preflightCheck,
  deploy,
  cancel,
  retryServer,
  exportTemplate,
  importTemplate,
  startListening,
  clearAll,
} = useBulkSetup();

const parallel = ref(true);
const showConfirmModal = ref(false);
const probingServers = ref(new Set<string>());
const isProbingAll = ref(false);

const allProbed = computed(() =>
  servers.value.length > 0 && servers.value.every(s => s.validated === true && !!s.diskInfo?.availableDisks?.length)
);

/** Servers queued for the next deploy, and the ones that will be skipped. */
const deployableCount = computed(() => readyServers.value.length);
const skippedCount = computed(() => notReadyServers.value.length);
const deploySkipWarnings = ref<string[]>([]);
const confirmServers = ref<typeof servers.value>([]);

const deployFailure = ref<string[] | 'preflight'>([]);
const deployBlockReasons = computed(() => {
  if (deployFailure.value !== 'preflight') return deployFailure.value;
  return deployableCount.value ? [] : blockReasons.value;
});

const globalDefaults = ref({
  username: 'root',
  password: '',
  authMethod: 'password' as 'password' | 'key',
  sshKeyPath: '',
  sshPassphrase: '',
  smbUser: '',
  smbPass: '',
  snapshotPolicy: DEFAULT_SNAPSHOT_POLICY as SnapshotPolicyName,
  wipeDrives: false,
});

const showGlobalSshPass = ref(false);
const showGlobalSmbPass = ref(false);
const showGlobalPassphrase = ref(false);

async function browseGlobalSshKey() {
  const filePath = await window.electron?.ipcRenderer.invoke('dialog:openSshKey');
  if (filePath) {
    globalDefaults.value.sshKeyPath = filePath;
  }
}

onMounted(() => {
  startListening();
  // Enable discovery for server selection dropdown
  window.electron?.ipcRenderer.invoke('discovery:setEnabled', true);
});

// ── Guided tour ────────────────────────────────────────────────────────────

const { onboarding, markDone } = useOnboarding();
const { requestTour, cancelTour, activeTour } = useTourManager();
const { settings } = useSettings();
const { settingsModalOpen } = useSettingsModal();
const scrollArea = ref<HTMLElement>();
const tourActive = computed(() => activeTour.value?.id === 'bulk-setup');
const examples = ref<BulkServerState[]>([]);
const visibleServers = computed(() => tourActive.value ? examples.value : servers.value);

watch(
  () => settings.value && settings.value.guidedToursEnabled !== false
    && !settingsModalOpen.value && !onboarding.value.bulkSetupTourDone,
  (eligible, _, onCleanup) => {
    if (!eligible) return;
    const timer = setTimeout(() => {
      if (servers.value.length) return;
      requestTour('bulk-setup', bulkTourSteps, () => {
        examples.value = [];
        return markDone('bulkSetupTourDone');
      });
    }, 500);
    onCleanup(() => clearTimeout(timer));
  },
  { immediate: true },
);

onBeforeUnmount(() => cancelTour('bulk-setup'));

function tourStep(target: string, message: string, count = 1): TourStep {
  return {
    target: `[data-tour="bulk-${target}"]`,
    message,
    placement: count === 2 && target !== 'defaults' ? 'top' : 'bottom',
    async onEnter() {
      // Rebuild the same scene when navigating backwards, without touching the live batch.
      examples.value.splice(count);
      while (examples.value.length < count) examples.value.push(createBulkServer());
      await nextTick();
      const area = scrollArea.value;
      if (!area) return;
      if (target === 'defaults' || target === 'templates' || !count) area.scrollTop = 0;
      if (target === 'probe-all' || target === 'deploy') area.scrollTop = area.scrollHeight;
    },
  };
}

const bulkTourSteps: TourStep[] = [
  tourStep('add', 'Start with Add Server. Select Next to see an example. The tour removes its examples when you finish or skip.', 0),
  tourStep('connection', 'Enter the server’s current IP address or hostname, SSH username and password. If discovery finds the server, you can select it below instead of typing its address.'),
  tourStep('key', 'Using an SSH key instead of a password? Open Advanced, select your private key and enter its passphrase if needed.'),
  tourStep('probe', 'Connect & Probe Disks is required before deployment. It checks SSH access and finds usable drives without changing the server. Resolve any errors before continuing.'),
  tourStep('mode', 'Simple creates the storage layout for you. Choose Custom to configure pools, RAID, datasets, users, groups and shares. Each server can use a different mode.'),
  tourStep('wipe', 'Leave this off to keep existing pools and shares. Enabling it permanently deletes the pools, their data and Samba shares during deployment. Back up your data first.'),
  tourStep('names', 'In Simple mode, set the hostname the server will use after setup. Share Name is the folder name users will see on the network.'),
  tourStep('snapshots', 'Choose how long to keep snapshots for file recovery. Off disables scheduled snapshots.'),
  tourStep('smb', 'Create the SMB account people will use to access the share. Enter a username and confirm the password.'),
  tourStep('root', 'By default, root uses the SMB password too. Uncheck this option to set and confirm a separate root password.'),
  tourStep('add', 'Use Add Server again for the next machine. Select Next to see what changes when you have two servers.'),
  tourStep('defaults', 'With two or more servers, Global Defaults appears here. Apply to all servers overwrites matching settings across the batch. Leave shared login fields blank to keep individual values.', 2),
  tourStep('templates', 'Export Template saves the batch as JSON. Import Template loads a saved batch, or use View Example Template to see the format.', 2),
  tourStep('probe-all', 'Connect & Probe All checks SSH access and disks across the batch. Review errors on each server and retry any that failed.', 2),
  tourStep('deploy', 'Deploy All opens a confirmation summary. Review which servers are ready and which will be skipped. Leave Parallel mode on to deploy several at once, or turn it off to run one at a time.', 2),
];

// Currently-running server label for the status bar
const currentServerLabel = computed(() => {
  const active = servers.value.find(s =>
    s.progress?.status === 'bootstrapping' || s.progress?.status === 'configuring'
  );
  if (!active) return '';
  return `${active.serverName || active.host}: ${active.progress?.label || ''}`;
});

// Total duration for completion summary
const totalDuration = computed(() => {
  const durations = servers.value
    .map(s => s.result?.durationMs)
    .filter((d): d is number => d != null);
  if (durations.length === 0) return '';
  const total = durations.reduce((a, b) => a + b, 0);
  return formatDuration(total);
});

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  return `${mins}m ${remSecs}s`;
}

async function onRetryFailed() {
  deployFailure.value = [];
  deploySkipWarnings.value = [];
  const failed = servers.value.filter(s => s.result && !s.result.success);
  for (const srv of failed) {
    // Re-check anything that never got past preflight before retrying it
    if (blockingReason(srv)) {
      await connectAndProbe(srv.id);
      if (blockingReason(srv)) continue;
    }
    await retryServer(srv.host);
  }
}

function onReset() {
  clearAll();
}

function onApplyDefaults() {
  applyGlobalDefaults(globalDefaults.value);
}

async function onConnectAndProbe(serverId: string) {
  deployFailure.value = [];
  probingServers.value.add(serverId);
  try {
    await connectAndProbe(serverId);
  } finally {
    probingServers.value.delete(serverId);
  }
}

async function onProbeAll() {
  deployFailure.value = [];
  isProbingAll.value = true;
  try {
    for (const srv of servers.value) {
      if (!srv.validated || !srv.diskInfo?.availableDisks?.length) {
        probingServers.value.add(srv.id);
        try {
          await connectAndProbe(srv.id);
        } finally {
          probingServers.value.delete(srv.id);
        }
      }
    }
  } finally {
    isProbingAll.value = false;
  }
}

async function onDeploy() {
  deployFailure.value = [];
  deploySkipWarnings.value = [];
  // Apply global defaults to any servers missing creds
  onApplyDefaults();
  // Run preflight checks (validate fields, SSH, probe disks)
  const { ok, reasons, readyIds } = await preflightCheck();
  if (!ok) {
    deployFailure.value = reasons.length ? 'preflight' : ['Preflight checks failed. Review each server card for details.'];
    return;
  }
  // Servers that failed preflight are skipped, not blocking
  deploySkipWarnings.value = reasons;
  confirmServers.value = servers.value.filter(s => readyIds.includes(s.id));
  showConfirmModal.value = true;
}

async function onConfirmDeploy() {
  showConfirmModal.value = false;
  const ids = confirmServers.value.map(s => s.id);
  try {
    await deploy({ parallel: parallel.value, maxConcurrency: 3 }, ids);
  } catch (err: any) {
    deployFailure.value = [err?.message || 'Deploy failed to start.'];
  }
}

function onCancel() {
  cancel();
}

function onExportTemplate() {
  const template = exportTemplate();
  const json = JSON.stringify(template, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bulk-setup-template-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function onImportTemplate() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const template = JSON.parse(text);
      if (template.servers && Array.isArray(template.servers)) {
        importTemplate(template);
      } else {
        alert('Invalid template file: missing "servers" array.');
      }
    } catch {
      alert('Failed to parse template file.');
    }
  };
  input.click();
}
</script>
