<p align="center">
  <img src="../assets/logos/logo-storage-wizard.png" alt="45Drives Storage Wizard" width="600" />
</p>

# 45Drives Storage Wizard — User Guide

Welcome to the **45Drives Storage Wizard** — the desktop application that takes a brand-new 45Drives server from the box to a fully configured, backed-up, off-site-replicated storage system.

This guide covers the entire journey end to end:

- The **Storage Wizard desktop app** (Windows, macOS, Linux) — your control centre
- The **Super Simple Setup wizard** — the server-side wizard that builds your storage pools and network shares
- **Remote Backups** — server-side backup tasks (Rsync, Cloud, ZFS) managed through the Task Scheduler
- **WireShield** — encrypted server-to-server tunnels for off-site backups

---

## How the Pieces Fit Together

The Storage Wizard is a desktop app that talks to your server over SSH and embeds the server's own web tools directly inside the app window. You almost never need to open a browser or type a URL.

```mermaid
flowchart TD
    A["45Drives Storage Wizard<br/>(desktop app on your computer)"]
    B["Super Simple Setup<br/>(server setup wizard)"]
    C["Backup Manager — Local Backups<br/>(this computer → server)"]
    D["Backup Manager — Remote Backups<br/>(Task Scheduler, server → anywhere)"]
    E["WireShield<br/>(encrypted server-to-server tunnel)"]
    F["Cloud storage<br/>(Dropbox, S3, B2, Azure…)"]
    G["Off-site 45Drives server"]

    A -->|Setup Wizard| B
    A -->|Backup Manager| C
    A -->|Backup Manager| D
    D -->|Connect Off-Site Server| E
    D --> F
    E --> G
    D -->|over the tunnel| G
```

| Component | Where it runs | What it does |
|---|---|---|
| **45Drives Storage Wizard** | Your computer | Discovery, setup, backup management, restore, logs |
| **Super Simple Setup** | The server | Builds ZFS pools, datasets, users, and Samba shares |
| **Task Scheduler** | The server | Runs scheduled server-side backups (Rsync, Cloud, ZFS) |
| **WireShield** | The server | Creates the encrypted WireGuard tunnel to a second site |

> **Note:** The Storage Wizard opens the server-side tools inside its own window. When this guide says "the Remote Backups tab," you are looking at the server's Task Scheduler rendered inside the desktop app.

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Installation](#2-installation)
   - [Windows](#windows)
   - [macOS](#macos)
   - [Linux](#linux)
3. [First Launch — The Dashboard](#3-first-launch--the-dashboard)
   - [Status Strip](#status-strip)
   - [Saved Servers](#saved-servers)
   - [Quick Actions](#quick-actions)
   - [Topology Map](#topology-map)
   - [Recent Activity and Upcoming Backups](#recent-activity-and-upcoming-backups)
4. [The Menu — Navigation, Themes, Logs, and Settings](#4-the-menu--navigation-themes-logs-and-settings)
   - [Settings](#settings)
   - [The Settings Footer](#the-settings-footer)
5. [Setting Up a New Server — The Setup Wizard](#5-setting-up-a-new-server--the-setup-wizard)
   - [Step 1: Welcome](#step-1-welcome)
   - [Step 2: Unboxing](#step-2-unboxing)
   - [Step 3: Plug-In Power](#step-3-plug-in-power)
   - [Step 4: Plug-In Ethernet](#step-4-plug-in-ethernet)
   - [Step 5: Power On](#step-5-power-on)
   - [Step 6: Discovered 45Drives Servers](#step-6-discovered-45drives-servers)
6. [Super Simple Setup — Configuring the Server](#6-super-simple-setup--configuring-the-server)
   - [Choose Setup — Simple or Custom](#choose-setup--simple-or-custom)
   - [Simple Path](#simple-path)
   - [Custom Path](#custom-path)
   - [Applying the Configuration](#applying-the-configuration)
7. [Bulk Server Setup](#7-bulk-server-setup)
8. [Server Management](#8-server-management)
   - [Destructive Changes and Admin Access](#destructive-changes-and-admin-access)
   - [Servers Added for Backups Only](#servers-added-for-backups-only)
   - [The Tabs](#the-tabs)
   - [Staged Changes](#staged-changes)
   - [VPN Tunnels](#vpn-tunnels)
9. [Manage Connections — The Credential Vault](#9-manage-connections--the-credential-vault)
10. [The Backup Manager](#10-the-backup-manager)
11. [Local Backups — This Computer to the Server](#11-local-backups--this-computer-to-the-server)
    - [Step 1: Create Backup Task](#step-1-create-backup-task)
    - [Step 2: Samba Login](#step-2-samba-login)
    - [Step 3: Summary](#step-3-summary)
    - [Step 4: Congratulations](#step-4-congratulations)
    - [Managing Local Backup Tasks](#managing-local-backup-tasks)
12. [Remote Backups — Server-Side Scheduled Tasks](#12-remote-backups--server-side-scheduled-tasks)
    - [Two Toolbars](#two-toolbars)
    - [Connecting to a Server](#connecting-to-a-server)
    - [The Backup Task List](#the-backup-task-list)
    - [Creating a Backup Task](#creating-a-backup-task)
    - [Choosing a Backup Type](#choosing-a-backup-type)
      - [Parameters — File Copy / Sync (Rsync)](#parameters--file-copy--sync-rsync)
      - [Parameters — Cloud Backup](#parameters--cloud-backup)
      - [Parameters — ZFS Backup (Server-to-Server)](#parameters--zfs-backup-server-to-server)
    - [Setting the Schedule](#setting-the-schedule)
    - [Running, Stopping, and Watching Progress](#running-stopping-and-watching-progress)
    - [Editing, Disabling, and Deleting Tasks](#editing-disabling-and-deleting-tasks)
    - [Viewing Logs](#viewing-logs)
    - [Remote Backup Settings](#remote-backup-settings)
13. [Cloud Accounts](#13-cloud-accounts)
    - [Supported Providers](#supported-providers)
    - [Adding an Account with Sign-In (OAuth)](#adding-an-account-with-sign-in-oauth)
    - [Adding an Account with Keys](#adding-an-account-with-keys)
    - [Editing and Removing Accounts](#editing-and-removing-accounts)
14. [Off-Site Backups with WireShield](#14-off-site-backups-with-wireshield)
    - [What WireShield Does](#what-wireshield-does)
    - [Before You Start — Ports and Firewalls](#before-you-start--ports-and-firewalls)
    - [Check This Server](#check-this-server)
    - [Pairing Two Servers](#pairing-two-servers)
    - [Managing Off-Site Connections](#managing-off-site-connections)
    - [Using the Tunnel in a Backup Task](#using-the-tunnel-in-a-backup-task)
15. [Restoring Data](#15-restoring-data)
    - [Restoring from a Local Backup](#restoring-from-a-local-backup)
    - [Restoring from a Remote Backup](#restoring-from-a-remote-backup)
    - [Snapshots](#snapshots)
16. [Automatic Updates](#16-automatic-updates)
17. [Viewing Logs](#17-viewing-logs)
18. [Frequently Asked Questions](#18-frequently-asked-questions)
19. [Troubleshooting](#19-troubleshooting)

---

## 1. System Requirements

### Desktop App — 45Drives Storage Wizard

| Component | Minimum | Recommended |
|---|---|---|
| **OS** | Windows 10 64-bit, macOS 11+ (Intel or Apple Silicon), Linux with a desktop environment | Windows 11, macOS 13+, Ubuntu 22.04+ / Rocky 9 |
| **CPU** | Dual-core x86_64 or Apple Silicon | 4+ cores |
| **RAM** | 4 GB | 8 GB |
| **Disk** | 500 MB for the app | 500 MB, plus working space for restores you download locally |
| **Display** | 800 × 600 (the window's minimum size) | 1440 × 900 or larger — the Backup Manager and Setup Wizard use wide layouts |
| **Network** | Wired or wireless LAN access to the server | Gigabit wired LAN for large backups |

> **Note:** The app is built on Electron, so any computer that runs a modern browser will run the Storage Wizard.

### Server — 45Drives Storage Server

| Component | Requirement |
|---|---|
| **OS** | Rocky Linux 8/9, Ubuntu 20.04/22.04, or Debian (Bookworm/Trixie) |
| **Management UI** | Cockpit (installed automatically during setup) |
| **Drives** | At least 1 drive. Simple setup picks the redundancy level for you — 2 drives are mirrored, 3–4 use RAID-Z1, and 5 or more use RAID-Z2. Custom setup also offers RAID-Z3 (5+ drives). |
| **Network** | Connected to a router or switch on the same network as your computer for initial setup |
| **Access** | An account with root or sudo privileges |

### Software Installed on the Server During Setup

When you connect for setup, the Storage Wizard checks for Super Simple Setup even if Houston Broadcaster is already running. If the module is missing, the Wizard installs it automatically using your SSH administrator account. If all required packages are current, the Wizard skips installation.

On a fresh server, the Wizard adds the 45Drives package repository and installs three packages directly:

| Package | Purpose |
|---|---|
| **cockpit-super-simple-setup** | The storage setup wizard that runs on the server |
| **cockpit-zfs** | The server's ZFS pool and dataset management UI |
| **wireshield** | Encrypted server-to-server VPN tunnels |

Everything else arrives automatically as a dependency of those three. You do not choose these, and you cannot skip them:

| Package | Pulled in by | Purpose |
|---|---|---|
| **cockpit** / **cockpit-bridge** / **cockpit-ws** | all three | The server's web management interface |
| **houston-broadcaster** | Super Simple Setup | The server-side API the desktop app talks to |
| **cockpit-scheduler** | Super Simple Setup | Scheduled server-side backup tasks |
| **zfsutils-linux / zfs** | Super Simple Setup, cockpit-zfs | Storage pools and datasets |
| **samba**, **samba-common-bin / samba-common-tools** | Super Simple Setup | Windows/macOS network file shares |
| **avahi-daemon / avahi**, **avahi-utils**, **libnss-mdns** | Super Simple Setup | mDNS so the app can discover the server by name on the LAN |
| **45drives-tools**, **python3-pyudev** | Super Simple Setup | Drive and chassis identification |
| **nfs-kernel-server / nfs-utils** | Super Simple Setup | Provides `exportfs`, the NFS export tooling. Nothing is exported unless you create an NFS share yourself — installing it does not start sharing anything. |
| **rsync** | Task Scheduler | File copy and sync backups |
| **rclone** (≥ 1.59) | Task Scheduler | Cloud storage backups and Cloud Accounts |
| **smartmontools**, **mbuffer**, **pv**, **netcat** | Task Scheduler | Drive health checks and backup transfer plumbing |
| **wireguard-tools** | WireShield | VPN tunnel networking |
| **podman**, **nmap**, **firewalld**, **miniupnpc**, **dnsmasq-base**, **bind9-dnsutils** | WireShield | Tunnel setup, port discovery, and firewall management |

Setup also opens three firewall ports: **9090/TCP** (Cockpit), **9095/TCP** (Houston Broadcaster), and **5353/UDP** (mDNS discovery). It uses `firewalld` on Rocky and `ufw` on Debian/Ubuntu.

---

## 2. Installation

Download the latest version from the **[Releases page](https://github.com/45Drives/houston-client-manager/releases)**. Under **Assets** on the newest release, pick the file that matches your operating system.

### Windows

| File to Download |
|---|
| `45Drives-Storage-Wizard-<version>-win-x64.exe` |

1. Double-click the downloaded `.exe`.
2. The installer lets you choose where to install. Accept the default or pick your own folder.
3. Finish the wizard and launch **45Drives Storage Wizard** from the Start Menu or the desktop shortcut.

![Windows installer wizard](images/install-windows-eb4997653e.png)
<!-- SCREENSHOT: The NSIS installer window on the "Choose Install Location" page, showing the 45Drives branding and the default install path. -->

> **Tip:** The installer is per-user and does not require administrator rights. Windows SmartScreen may show a warning the first time — choose **More info → Run anyway**.

### macOS

There is one macOS build and it is **universal** — the same file runs natively on Apple Silicon and Intel. There are no separate `arm64` and `x64` downloads.

| File to Download | When to use it |
|---|---|
| `45Drives-Storage-Wizard-<version>-mac-universal.pkg` | **Recommended.** Installs the app and sets up scheduled Local Backups in one step. |
| `45Drives-Storage-Wizard-<version>-mac-universal.dmg` | Classic drag-to-Applications install. |

**Installing with the `.pkg` (recommended)**

1. Double-click the `.pkg`.
2. Follow the installer and enter your Mac's administrator password when prompted.
3. Launch **45Drives Storage Wizard** from Applications or Launchpad.

The installer puts the app in `/Applications` and, using the password you already entered, installs the background service that runs Local Backups. Because that work happens inside the macOS Installer, the app itself never has to ask you for an administrator password later.

**Installing with the `.dmg`**

1. Double-click the `.dmg`.
2. Drag **45Drives Storage Wizard** into the **Applications** folder.
3. Launch it from Applications or Launchpad.

With the `.dmg`, the background service is not installed up front. The first time a Local Backup runs, macOS will ask for your administrator password once so the service can be installed.

![macOS DMG install — drag the app into Applications](images/install-macos-dmg-c88074fb1c.png)
<!-- SCREENSHOT: The mounted .dmg window showing the 45Drives Storage Wizard icon and the arrow pointing at the Applications folder alias. -->

![macOS PKG install — the Installer running](images/install-macos-pkg-9e5b66dca3.png)
<!-- SCREENSHOT: The macOS Installer running the .pkg, on the Installation Type or authentication step, showing the 45Drives Storage Wizard name and the administrator password prompt. -->

> **Important:** Local Backups on macOS run from a system background service, not from cron, so they keep running when you are signed out. That service is installed at `/Library/Application Support/45Drives/Houston/bin/StorageWizardBackup`. If you back up a protected folder — Desktop, Documents, Downloads, iCloud Drive, your Photos library, or an external volume under `/Volumes` — you must switch that file on under **System Settings → Privacy & Security → Full Disk Access**. macOS never prompts for Full Disk Access, so this toggle has to be turned on by hand; the app detects the situation and walks you through it on the backup Summary screen. See [What macOS Asks For](#what-macos-asks-for-macos-only).

### Linux

| Distribution | File | Install Command |
|---|---|---|
| Ubuntu / Debian | `45Drives-Storage-Wizard-<version>-linux-amd64.deb` | `sudo apt install ./45Drives-Storage-Wizard-<version>-linux-amd64.deb` |
| Rocky / RHEL / Fedora | `45Drives-Storage-Wizard-<version>-linux-x86_64.rpm` | `sudo dnf install ./45Drives-Storage-Wizard-<version>-linux-x86_64.rpm` |
| Arch / Manjaro | `45Drives-Storage-Wizard-<version>-linux-x64.pacman` | `sudo pacman -U 45Drives-Storage-Wizard-<version>-linux-x64.pacman` |

The packages pull in `smbclient` / `samba-client`, `cifs-utils`, `rsync`, and `cron` / `cronie`, which the app needs for Local Backups.

Launch the app from your desktop application menu once installation completes.

![Launching the app on Linux](images/install-linux-992e7964db.png)
<!-- SCREENSHOT: The 45Drives Storage Wizard entry in a Linux desktop application menu (GNOME Activities or similar), showing the app icon and name. -->

> **Note:** On Linux, Local Backups are scheduled with cron. The first time you create one you will be prompted for your administrator password so the app can set up the server connection.

---

## 3. First Launch — The Dashboard

When you open the app you land on the **Dashboard**. The window title shows the app name and version — for example, *45Drives Storage Wizard v1.8.0*.

![Dashboard overview](images/dashboard-overview-68d5e03f3f.png)
<!-- SCREENSHOT: Full app window on the Dashboard with at least one saved server, a couple of scheduled tasks, and the Quick Actions sidebar visible. Window title bar showing "45Drives Storage Wizard v<version>" should be included. -->

### Status Strip

Across the top of the main column:

- **`X Scheduled Tasks`** — a green dot and the number of backup tasks currently scheduled.
- **`Y Failed`** — a red dot and the number of tasks that failed recently. This only appears when there are failures.
- **Viewing: `<server name>`** — the server whose details are currently shown, or *"Select a server to view details"*.
- **Show Topology / Hide Topology** — toggles the backup network map.

If any tasks have failed, an alert banner appears: *"N backup tasks failed recently."* with a **View Backups** button that jumps straight to the Backup Manager.

### Saved Servers

The **Saved Servers** card lists your saved servers, five at a time. Each row shows a reachability dot (green online, grey offline), the server's name, a gold star if it is a favourite, and `username@host` with the share name and when it was last used. A grey **Backup only** badge marks servers that were added for backups alone — *"Added for backups only — no admin credential is stored on this computer"*.

Two buttons sit in the card header:

| Button | What it does |
|---|---|
| **Manage Connections** | Opens the credential vault (saved logins) |
| **+ Add** | Opens the Add Server modal |

**+ Add** offers three ways to bring a server into the app:

| Option | Use it when |
|---|---|
| **Set Up New Server** | *"Configure storage, shares, and install server software"* — runs the full wizard against factory-fresh hardware |
| **Add Existing Backup Server** | *"Connect to a server that's already set up"* — registers it with the app without touching its storage or shares |
| **Connect for Backup Only** | *"Use a share someone gave you — no admin access needed"* — stores only the Samba share details, so backups run but the server cannot be managed from here |

![Add Server — choosing how to add](images/add-server-choose-31ab7291fc.png)
<!-- SCREENSHOT: The Add Server modal on its first step showing all three options stacked — Set Up New Server, Add Existing Backup Server, and Connect for Backup Only — each with its icon and subtitle. -->

For **Add Existing Backup Server**, use an administrator account. Enter the SMB username and password separately, or select **Use the admin username and password for Samba** if both logins match. An SSH key replaces the password for SSH only; app registration still needs the admin password.

![Add Existing Backup Server with Samba credential reuse enabled](images/add-existing-backup-server-credentials-6a869bf41a.png)

The wizard checks dependencies each time and skips installation when they are current. Clicking outside the wizard keeps it open. To change a saved username/server combination, use **Manage Connections** instead of adding it again.

![Saved Servers card](images/dashboard-saved-servers-fa97ca3c8e.png)
<!-- SCREENSHOT: The Saved Servers card with two or three servers listed (status dot, name, favourite star, username@host subtitle), the Manage Connections and + Add buttons in the header, and one row hovered so its gear icon is visible. -->

The card works three ways:

| Action | Result |
|---|---|
| **Single-click a row** | Selects that server, so the Storage, System Health, and Recent Activity panels show its details. The row is marked **Viewing**. |
| **Gear icon** (hover a row) | Opens that server's **Server Management** page |
| **Double-click a row** | Also opens **Server Management** |

If any saved logins have gone unused for 30 days or more, an amber banner at the bottom of the card names them and points you at **Manage Connections**.

Below Saved Servers, the **Storage** and **System Health** cards summarise capacity usage and overall server health for the selected server. For a **Backup only** server the Storage card instead reads *"Storage details aren't available"* — the app has no administrator credential to read its datasets with. Backups still run normally, and **Connection Details** opens what the app does know about it.

![A server marked Backup only](images/dashboard-backup-only-14c94fe169.png)
<!-- SCREENSHOT: A Saved Servers row carrying the grey "Backup only" badge with its padlock icon, and beside or below it the Storage card in its "Storage details aren't available" state with the Connection Details button. -->

![Storage and System Health cards](images/dashboard-storage-health-abca8754a1.png)
<!-- SCREENSHOT: The two side-by-side cards showing pool capacity usage (bar or donut) and the system health summary for a connected server. -->

### Quick Actions

The sidebar on the right leads with **Quick Actions**:

| Button | Destination |
|---|---|
| **Setup Single Server** | The Setup Wizard (one server, guided end to end) |
| **Setup Multiple Servers** | Bulk Server Setup |
| **Manage Backups** | The Backup Manager |
| **Logs** | The log viewer |
| **Settings** | The Settings modal |

![Quick Actions sidebar](images/dashboard-quick-actions-56695e917b.png)
<!-- SCREENSHOT: The right-hand sidebar showing the "Quick Actions" heading with the primary-coloured badge and the five buttons in their 2-column grid. -->

### Topology Map

**Show Topology** draws a live map of your backup network: this computer, your servers, cloud destinations, and any WireShield tunnels between sites. Every tunnel you create shows up here, which makes it the fastest way to confirm an off-site link is live.

![Backup topology map](images/dashboard-topology-map-3617d3beac.png)
<!-- SCREENSHOT: The expanded topology map with this computer, at least two servers, a cloud destination node, and a WireShield tunnel link drawn between two sites. -->

### Recent Activity and Upcoming Backups

- **Recent Activity** is a table of your most recent backup runs. A green dot means success, red means failure, and a spinning icon means the task is running right now.
- **Upcoming Backups** in the sidebar is a mini week calendar showing what is scheduled next.
- **Last Backup** and **Last Restore** cards show the most recent of each.
- **Getting Started** appears until you have completed the basic onboarding steps, and disappears afterwards.

![Recent Activity and Upcoming Backups](images/dashboard-activity-upcoming-89e0189d80.png)
<!-- SCREENSHOT: Side-by-side crop of the Recent Activity table (mixed green success and red failure dots, plus one spinning "running" row) and the Upcoming Backups mini week calendar in the sidebar. -->

---

## 4. The Menu — Navigation, Themes, Logs, and Settings

The hamburger button (☰) in the top-right corner opens the app menu.

![App menu open](images/menu-open-2304667094.png)
<!-- SCREENSHOT: The slide-out menu panel open, showing the "Menu" header, the Navigation section with all five items (Dashboard, Setup Wizard, Backup Manager, View Logs, Settings) and the Appearance section below it. -->

**Navigation**

| Item | Opens |
|---|---|
| **Dashboard** | The main dashboard |
| **Setup Wizard** | The new-server setup flow |
| **Backup Manager** | Local and Remote backups |
| **View Logs** | The log viewer modal |
| **Settings** | The Settings modal |

**Appearance**

Four theme swatches change the app's colour scheme to match your 45Drives product line:

| Theme | Colour |
|---|---|
| **45Drives** | Red |
| **45Homelab** | Blue |
| **45Pro** | Green |
| **45Studio** | Purple |

A **Light / Dark** toggle sits beside them. Your choice is remembered between sessions and is also passed through to the server tools embedded in the app, so everything matches.

**In Progress**

Whenever something is actually running, an extra **In Progress** section appears below Appearance. It is hidden when nothing is happening. Each running job gets its own card with a live progress bar:

| Job | Card shows |
|---|---|
| A backup | Task name, percentage (or *"Backing up"* when no percentage is available yet), and a **Stop Backup** button |
| A restore | *"Restoring \<name\>"*, overall percentage, the current file and its position in the queue, plus **View Restore** and **Cancel** buttons |
| A server-side operation | The operation label, percentage or phase, the current file, the server address, and a **Cancel** button when the operation can be cancelled |

This means you can close the Backup Manager and still keep an eye on a long transfer from anywhere in the app.

![Menu — In Progress section](images/menu-in-progress-250d42a9f5.png)
<!-- SCREENSHOT: The menu panel with a backup running, so the In Progress section is visible — at least one backup card with its progress bar and Stop Backup button, ideally alongside a restore card showing View Restore and Cancel. -->

### Settings

The Settings modal has five panels grouped under **Servers**, **Client**, **Network** and **System**:

![Settings modal](images/settings-modal-19f56a73cf.png)
<!-- SCREENSHOT: Servers > Saved with all four groups visible. System contains Updates and Advanced. -->

**Servers → Saved**

Your saved servers. For each one you can:

- Mark it as a **favorite** (star icon) so it appears at the top of dropdowns
- Give it a **display name** (click the pencil, type a name, click **Save**)
- **Remove** it from the saved list

**Client → Display**

| Setting | Description |
|---|---|
| **Server display format** | How servers appear in dropdowns and lists — *Hostname (IP)*, *Hostname only*, or *IP only* |
| **Show notification toasts** | Display in-app notifications for backup events |
| **Guided tours** | Show step-by-step guided tours for new features and views |
| **Reset guided tours** | Available after you finish or skip any tour or dismiss a welcome screen. Resets all walkthroughs and welcome screens. With guided tours enabled, the Bulk Server Setup tour restarts when you close Settings if the server list is empty. |

![Settings — client display](images/settings-client-display-0a08a7a9e7.png)
<!-- SCREENSHOT: The Client > Display panel showing all four rows: the Server display format dropdown, the notification toasts and guided tours toggles, and the Reset guided tours button. -->

**Network → Connection**

| Setting | Description | Range |
|---|---|---|
| **Auto-connect favorites** | Automatically connect when a favorite server is selected | On / Off |
| **SSH Connection timeout** | Seconds to wait when connecting to a server | 5–120 seconds |
| **Fast SSH ciphers** | Use AES-128-GCM for faster LAN transfers (requires AES-NI on both ends) | On / Off |
| **Fallback network scan** | Scan the network when automatic discovery fails | On / Off |

Below these, a **Discovery Timing** group holds two more values:

| Setting | Description | Range |
|---|---|---|
| **Scan interval** | How often the app re-scans the network for servers | 2–60 seconds |
| **Inactivity timeout** | How long a server may go unseen before it drops off the discovered list | 10–600 seconds |

![Settings — network and connection](images/settings-network-connection-7b71b0fe45.png)
<!-- SCREENSHOT: The Network > Connection panel showing the four setting rows with their toggles and inputs, plus the "Discovery Timing" heading below with the Scan interval and Inactivity timeout number fields. -->

**System → Updates**

Shows the **Current version** of the app alongside its update status, and lets you drive the updater by hand instead of waiting for the automatic check:

| Button | When it appears |
|---|---|
| **Check for Updates** | Always. Reads **Checking…** while it works. |
| **Download Update** | When a newer version is available |
| **Install Now** (Linux) / **Restart & Install** (Windows, macOS) | Once the update has finished downloading |
| **Show Details** | When an update is pending — reopens the update notification with its release notes |

While a download runs, a progress bar and *"N% complete"* appear here. Release notes for an available version are shown above the buttons.

To check **Houston Broadcaster**, select a saved server and click **Check for Server Updates**. This uses the saved administrator username and password. It shows the installed version and any newer version available without installing packages. Backup-only connections and SSH keys alone cannot run this check.

![Settings — System > Updates](images/settings-updates-838e637e0f.png)
<!-- SCREENSHOT: System > Updates with the app version and the Houston Broadcaster version check result for a saved server. -->

**System → Advanced**

| Setting | Description | Range |
|---|---|---|
| **Log retention** | How long to keep log files before they are cleaned up | 1–365 days |

**Reset All Settings** sits at the bottom of this panel and returns every preference to its default — *"This resets all preferences to their defaults. Saved servers are not affected."*

### The Settings Footer

A footer runs along the bottom of the modal. **Unsaved changes** appears on the left the moment you alter anything, and **Save** stays disabled until then. **Cancel** closes without applying. A **User Guide** link opens this document on GitHub in your browser.

> **Tip:** If discovery never finds your server, turn on **Fallback network scan**. Automatic discovery uses mDNS, which some networks block.

---

## 5. Setting Up a New Server — The Setup Wizard

Click **Setup Single Server** from Quick Actions, or **Setup Wizard** from the menu. This flow walks you through the physical setup of the hardware and then hands off to the server's own configuration wizard.

Every step has **Back** and **Next** buttons at the bottom.

> **Tip:** Anywhere you see the **?** icon, hover your mouse over it — Houston Commander, the built-in helper, has extra guidance for that field.

### Step 1: Welcome

*"Welcome to the 45Drives Setup Wizard!"*

An introduction explaining that balancing capacity, performance, and redundancy is complicated, and that this wizard applies 45Drives' best practices for you. Click **Next**.

![Setup Wizard — Welcome](images/setup-01-welcome-81134b16b7.png)
<!-- SCREENSHOT: The Welcome step with the full intro text, the Houston Commander helper icon visible, and the Back / Next buttons at the bottom. -->

### Step 2: Unboxing

*"Unboxing"*

Insert your drives into the chassis.

- Drives purchased from 45Drives arrive in a separate, securely packaged box.
- If you are supplying your own drives, use drives of the same capacity wherever possible.
- The storage bays are **caddiless for 3.5" drives**. 2.5" drives can be used, but they **require caddies**.

![Setup Wizard — Unboxing](images/setup-02-unboxing-b4517d4379.png)
<!-- SCREENSHOT: The Unboxing step showing the "Insert Drives" diagram illustration and the caddiless-bay note. -->

### Step 3: Plug-In Power

*"Plug-In Power"*

Connect the supplied power cord to the power port on the back of the server, then to a wall outlet — or, better, to a UPS.

> **Tip:** A UPS protects the server from sudden shutdowns caused by power loss or fluctuation, which is the single most common cause of storage corruption.


### Step 4: Plug-In Ethernet

*"Plug-In Ethernet"*

Connect the supplied Ethernet cable from the back of the server to a **router or network switch**.

> **Important:** This is a Network Attached Server (NAS), not a Direct Attached Server (DAS). Connecting the server directly to a computer will not work.


### Step 5: Power On

*"Power On"*

Press the power button on the server. Give it a minute or two to boot before continuing.


### Step 6: Discovered 45Drives Servers

*"Select a 45Drives Server to Setup"*

This screen has two halves.

![Setup Wizard — Discovered 45Drives Servers](images/setup-06-discovery-975bab9097.png)
<!-- SCREENSHOT: The full discovery step showing both columns: on the left the "Select a server" dropdown expanded with discovered entries in "ServerName (IP)" format, the "Connect manually via IP" field and Rescan Servers button; on the right the Username and Password fields with the eye toggle and the credentials note. -->

**Left — finding the server**

| Field | What to do |
|---|---|
| **Select a server** | Choose your server from the dropdown. Entries appear as *ServerName (IP)*. If nothing is listed yet, wait a moment and click **Rescan Servers**. |
| **Connect manually via IP** | If the server never appears, type its IP address here (for example `192.168.1.123`). |
| **Rescan Servers** | Searches the network again |
| **Start Over** | Returns to the beginning of the wizard |

**Right — signing in**

| Field | What to do |
|---|---|
| **Username** | The server login. Defaults to `root`. |
| **Password** | The password for that account. Use the eye icon to reveal what you typed. |

> **Note:** These credentials are used to securely connect to the server, install the required software, and automatically log you into the server's management interface. An account with admin or sudo-level privileges is required.

Click **Next**. The button changes to **Installing…** while the app connects over SSH and installs the server components. Status messages appear as it works, and **Show detailed log (N lines)** expands the raw output if you want to watch exactly what is happening — click it again to hide it. If something goes wrong, a **Troubleshooting steps** section appears with a **?** icon you can hover for details.

![Setup Wizard — installing server components](images/setup-06-installing-a6d109b7e6.png)
<!-- SCREENSHOT: The discovery step mid-install: the Next button showing "Installing…", a spinner and a progress status message. If possible, a second variant showing the "Troubleshooting steps" error state. -->

When installation finishes, the app opens the server's **Super Simple Setup** wizard directly inside the app window.

---

## 6. Super Simple Setup — Configuring the Server

This is the server-side wizard that actually builds your storage. It runs inside the Storage Wizard window, so it looks and behaves like part of the app.

### Choose Setup — Simple or Custom

*"Set Up Your Server"* — "Choose how you'd like to set up your storage server."

Two cards are presented:

| Card | Badge | Description |
|---|---|---|
| **SIMPLE** | Recommended | "Quick and effortless. Let the wizard configure your storage using 45Drives' best practices based on the drives installed." *Great for beginners.* |
| **CUSTOM** | Advanced | "Full control over ZFS pools, datasets, Samba shares, users, and groups. Fine-tune every aspect of your server configuration." *For advanced users.* |

Below the cards, **Learn About Our Best Practice Storage Architecture** explains how ZFS, Samba, and client backups fit together, with a **Watch the Video** button.

![Choose Setup — Simple or Custom](images/sss-00-choose-setup-e519c974bf.png)
<!-- SCREENSHOT: The "Set Up Your Server" screen with both cards side by side — SIMPLE with its "Recommended" badge and CUSTOM with its "Advanced" badge — plus the best-practice learning section and Watch the Video button underneath. -->

Choose **SIMPLE** unless you have a specific reason to override the defaults. The Simple path produces a correctly configured, production-ready server.

---

### Simple Path

The Simple path is four steps: Credentials → Drives → Summary → Complete.

#### Simple Step 1: Storage Server Set Up

*"Enter your server information below."*

> **Important:** Save the **Server Name**, **Network Folder Name**, **Username**, and **Password** somewhere safe before continuing. These are essential for accessing your storage server, and they cannot be recovered later.

| Field | Rules |
|---|---|
| **Server Name** | The name your server is known by on the network. Letters, numbers, and dashes only — no spaces or special characters. Cannot start or end with a hyphen. Maximum 63 characters. Leave blank to keep the current hostname. |
| **User Name** | The admin user that will access your storage. Lowercase letters and numbers only, no spaces. Cannot be a reserved name (`root`, `admin`, `guest`, `daemon`, and similar) or an account that already exists. |
| **Password** | Minimum 8 characters, and must include one uppercase letter, one number, and one special symbol (`!@#$%^` etc). |
| **Confirm Password** | Must match exactly. |
| **Network Folder Name** | The name of your shared folder (the "share"). Letters, numbers, dashes, and underscores only — **no spaces**. |

Two optional security controls sit below the fields. Both are **off** by default, so a stock setup leaves the server's existing root access exactly as it found it:

| Checkbox | Default | What it does |
|---|---|---|
| **Change Root Password?** | Off | *"Leave this off to keep the root password exactly as it is today. Turn it on only if you want to set a new one now."* |
| **Use the same password for root account?** | Off | Only shown when **Change Root Password?** is on. Sets the root password to the same value as your storage password. Untick it to get separate **Root Password** and **Confirm Root Password** fields with the same strength rules. |
| **Disable Root SSH** | Off | *"Optional extra hardening. Blocks remote SSH logins as root, so anyone connecting must sign in as a regular user and then use sudo. Leave it off if your team or a support technician needs direct root SSH access."* |

> **Important:** Leave **Disable Root SSH** off unless you are certain. The Storage Wizard, Bulk Setup, and 45Drives support all connect over SSH, and several of them expect to be able to sign in as root.

A live **Folder Preview** shows exactly how the share will appear in Windows File Explorer — for example `\\myserver.local\data`.

![Simple Setup — Storage Server Set Up](images/sss-simple-01-server-setup-2dffc79398.png)
<!-- SCREENSHOT: The "Storage Server Set Up" step with all fields filled in: Server Name, User Name, Password and Confirm Password (masked, eye icons visible), the unticked "Change Root Password?" and "Disable Root SSH" checkboxes, Network Folder Name, and the Folder Preview graphic showing \\servername.local\foldername. -->

When you click **Next**, a confirmation dialog appears reminding you to save your credentials. Click **OK, Proceed** if you have already recorded them, or **Back** to go store them first.

![Save your credentials confirmation dialog](images/sss-simple-01-credentials-confirm-11dc870e68.png)
<!-- SCREENSHOT: The modal warning the user to save their username, password and especially the root password, with the "OK, Proceed" and "Back" buttons. -->

#### Simple Step 2: Storage Drive Summary

*"Based on the quantity of storage drives you installed in the server, we will setup the storage array with a balance of capacity, performance, and redundancy."*

![Simple Setup — Storage Drive Summary](images/sss-simple-02-drive-summary-7895d9474e.png)
<!-- SCREENSHOT: The full Storage Drive Summary step: the 3D chassis drive canvas on the left with one drive selected/highlighted, the Drive Properties panel populated on the right, the green "No issues found." Issues panel, and the planned pool layout below with its per-group redundancy lines and total usable capacity. -->

**Left panel — the drive view.** A 3D representation of your chassis with every drive bay. Click a drive to inspect it. The view refreshes automatically every few seconds, so if a drive is missing, reseat it and watch it appear.

**Right panel — Drive Properties and Issues.**

- **Drive Properties** shows the selected drive's model, serial, capacity, type (HDD/SSD), health, rotation rate, and firmware. If nothing is selected it prompts *"⇐ Select a drive to view its details."*
- **Issues** shows *"No issues found."* in green when everything is healthy, or lists warnings — missing drives, size mismatches, or health problems — along with the affected slot IDs.

**Wipe all drives.** If any drive contains existing data, a **Wipe all drives** checkbox appears with a summary of the wipe method and slot count. Click **Change method** to choose:

| Method | Behaviour |
|---|---|
| **Full erase** | Every block on the drive is overwritten. Secure, but can run for **hours** on large hard drives and cannot be safely interrupted. |
| **Quick wipe** | Removes partition tables and filesystem signatures only. Fast. |

![Choose a wipe method](images/sss-simple-02-wipe-method-a0569c3f9b.png)
<!-- SCREENSHOT: The Wipe Method modal showing both options — Full erase and Quick wipe — with their descriptions and the confirm/cancel buttons. -->

**Planned pool layout.** Below the drive view the wizard spells out exactly what it intends to build. You do not choose a RAID level here — Simple setup builds a single storage pool from every detected drive and picks the redundancy level to match the drive count:

| Drives detected | Layout |
|---|---|
| 5 or more | **RAID-Z2** — survives 2 simultaneous drive failures |
| 3 or 4 | **RAID-Z1** — survives 1 drive failure |
| 2 | **Mirror** |
| 1 | No redundancy |

A chassis holding both hard drives and SSDs gets one redundancy group of each, so media types are never mixed inside a single group. Any drive that cannot join a group is held as a **hot spare**, provided it is large enough to replace a data drive; anything too small is listed as left out.

Each planned group is listed on its own line — for example *"Group 1 — 8 drive(s) as RAID-Z2, tolerating 2 disk failure(s)."* — followed by **Total usable capacity** and, where applicable, how many drives are held as hot spares.

**Automatic protection.** Simple setup always schedules:

- **Snapshots** — **hourly** (kept for 1 day), **daily** (kept for 1 week), and **weekly** (kept for 1 month), so you can roll back to multiple points in time.
- A weekly **Scrub** task to verify data integrity.

**Next** is disabled while any errors are present.

#### Simple Step 3: Summary

*"You're almost finished! A summary of information can be found below."*

The screen shows your configuration in columns:

- **System Summary** — Server Name, User Name, Password (hidden, with an eye icon to reveal), and Network Folder Name.
- **Samba Summary** — share name, path, permissions, and who has access.
- **Storage ZFS Summary** — pool name, available capacity, each virtual device with its type and redundancy, and the dataset name.

![Simple Setup — Summary](images/sss-simple-03-summary-c4f6494137.png)
<!-- SCREENSHOT: The Summary step showing the System Summary column (with the masked password and eye toggle) and the Samba and Storage ZFS Summary panels, plus the orange data-loss warning banner at the bottom and the Complete Setup button. -->

> **Warning:** Completing this setup will delete any pre-existing pools and shares on the system. If you have done ZFS or Samba configuration outside of this application, you may lose data. If you have not, disregard this warning and continue.

Click **Complete Setup**.

---

### Custom Path

The Custom path is six steps and gives you control over every option. Choose it when you need specific RAID levels, extra datasets, additional users, or multiple Samba shares.

#### Custom Step 1: Server Info

*"Configure your server identity, admin credentials, and security settings."*

| Field | Notes | Default |
|---|---|---|
| **Server Name** | Hostname. Letters, numbers, dashes. Max 63 characters. | Current hostname |
| **Admin Username** | Lowercase letters and numbers, no spaces. Max 32 characters. Cannot be reserved or already in use. | — |
| **Admin Password** / **Confirm Password** | 8+ characters with an uppercase letter, number, and symbol. | — |
| **Timezone** | Used for scheduling and log timestamps. | Auto-detect |
| **Change Root Password** | *"Leave this off to keep the existing root password. Turn it on to set a new one during setup."* Ticking it reveals **Reuse Admin Password**, or **Root Password** / **Confirm Root Password** if you would rather set a separate one. | Off |
| **Disable Root SSH** | Optional extra hardening. Blocks remote SSH logins as root; your admin user can still use `sudo`. | Off |
| **Sync Time via NTP** | Keeps the server clock accurate automatically. | On |

![Custom Setup — Server Info](images/sss-custom-01-server-info-c3d5fab291.png)
<!-- SCREENSHOT: The "Custom Setup — Server Info" step with the two-column field grid: Server Name, Admin Username, Admin Password + Confirm, the Timezone dropdown open, the unticked Change Root Password and Disable Root SSH checkboxes, and the ticked Sync Time via NTP checkbox. -->

#### Custom Step 2: ZFS Configuration

*"Configure your ZFS storage pool and dataset. Select drives, choose a RAID level, and set options."*

**RAID Level**

| Level | Minimum Drives | Failure Tolerance |
|---|---|---|
| **Stripe** | 1 | None |
| **Mirror** | 2 | Half the drives |
| **RAID-Z1** | 3 | 1 drive |
| **RAID-Z2** | 4 | 2 drives |
| **RAID-Z3** | 5 | 3 drives |

**Use recommended** picks the level 45Drives would choose for the number of drives you have selected.

**Drive Selection** uses the same 3D chassis view alongside a table showing slot, model, serial, capacity, type, and health. The heading tracks your progress: *"Select Drives (4 selected, minimum 3)"*. An **Issues** section lists any problems, and a **Wipe all drives** option is available exactly as in the Simple path.

![Custom Setup — ZFS drive selection](images/sss-custom-02-zfs-drives-a6de93b193.png)
<!-- SCREENSHOT: The ZFS Configuration step showing the RAID Level dropdown and the "Use recommended" button, the 3D chassis canvas beside the drive table with checkboxes, and the "Select Drives (N selected, minimum M)" heading. -->

**Storage Pool options**

| Option | Description | Default |
|---|---|---|
| **Pool Name** | Root of your storage hierarchy | `tank` |
| **Auto-expand** | Grow the pool when larger disks are added | Off |
| **Auto-replace** | Automatically replace failed drives if a spare exists | On |
| **Auto-trim (SSD)** | Enable TRIM. Not needed for HDDs. | Off |
| **Force create** | Create even if disks are in use. Use with caution. | Off |
| **Compression** | LZ4 (recommended), ZSTD, GZIP, Off | LZ4 |
| **Dedup** | Off (recommended), On, Verify | Off |
| **Record Size** | 4K – 1M | 128K |

**Dataset options**

| Option | Description | Default |
|---|---|---|
| **Name** | Also used as the default Samba share name. Letters, numbers, dashes, and underscores only — **no spaces**. | Your folder name |
| **Compression** | LZ4 (recommended), ZSTD, GZIP, Off | LZ4 |
| **Access Time** | Off (recommended) or On | Off |
| **Case Sensitivity** | Sensitive, Insensitive, Mixed | Sensitive |
| **Dedup** | Off (recommended), On, Verify | Off |
| **Record Size** | 4K – 1M | 128K |

The first dataset is the primary one and maps to your Samba share. **+ Add Dataset** creates additional datasets inside the same pool, each with its own copy of the options above; the trash icon removes one.

![Custom Setup — pool and dataset options](images/sss-custom-02-zfs-options-493a411881.png)
<!-- SCREENSHOT: The expanded Storage Pool and Dataset configuration panels showing Pool Name, the four toggles (auto-expand, auto-replace, auto-trim, force create), Compression / Dedup / Record Size dropdowns, the dataset Name / Compression / Access Time / Case Sensitivity fields, and the "+ Add Dataset" button. -->

#### Custom Step 3: Users & Groups

*"Create users and groups for your server. The admin user from Step 1 is included automatically."*

**Groups** — click **+ Add Group** and enter a name. Lowercase letters, numbers, underscores, and dashes; max 32 characters; no duplicates.

**Users** — the admin user from Step 1 is shown with an **Admin** badge and is automatically added to `sudo` and `wheel`. Tick **Add to additional groups** to put it in more groups.

Click **+ Add User** for each additional account:

| Field | Notes |
|---|---|
| **Username** | Lowercase letters, numbers, underscores, dashes. Cannot duplicate an existing or reserved name. |
| **Password** | Optional |
| **Groups** | Tick any wizard-created group or existing system group |
| **SSH Public Key** | Optional. Must be a valid `ssh-rsa`, `ssh-ed25519`, `ssh-dss`, or `ecdsa-sha2-*` key. |

![Custom Setup — Users & Groups](images/sss-custom-03-users-groups-e8007d4fb4.png)
<!-- SCREENSHOT: The Users & Groups step showing the Groups section with two groups added and the "+ Add Group" button, the highlighted Admin user block with its "Admin" badge, and one additional user expanded showing Username, Password, group checkboxes, and the SSH Public Key textarea. -->

#### Custom Step 4: Samba Shares

*"Configure Samba (SMB) network shares. The primary share maps to your ZFS dataset for compatibility with backup/restore."*

**Shares.** The **Primary** share is created from your ZFS dataset and its name is locked. Click **+ Add Share** for more. Each share has:

- **Share Name**, **Path**, and **Description**
- Four toggles: **Guest access**, **Read only**, **Browseable**, **Inherit permissions**
- **Access** — tick **All users**, or untick it and pick specific **Users** and **Groups**

![Custom Setup — Samba Shares](images/sss-custom-04-samba-9643f556a8.png)
<!-- SCREENSHOT: The Samba Shares step showing the locked Primary share (with its "Primary" badge and disabled name field), one additional share below it, the four permission toggles, and the Access section with "All users" unticked so the user and group checkboxes are visible. -->

**Samba Credentials.** Samba passwords are separate from system passwords. By default, every user created in the previous step gets their system password set as their Samba password. Untick **Use same password as system account for all users** to manage them separately. Per-user Samba passwords can be set after setup through the Samba management interface.

**Advanced Settings** (collapsible)

| Setting | Description | Default |
|---|---|---|
| **Workgroup** | Windows workgroup or domain name | `WORKGROUP` |
| **Server String** | Description shown in the network browser. `%v` is replaced with the Samba version. | `Samba %v` |
| **Log Level** | 0 Minimal, 1 Normal, 2 Verbose, 3 Debug | 0 |

#### Custom Step 5: Summary

*"Review your configuration below."*

A full breakdown across columns: **System** (server name, admin user, password, timezone, whether the root password will be changed or left **Unchanged**, whether root SSH is **Enabled** or **Disabled**, and NTP), **Users & Groups**, **Samba** (workgroup, server string, log level, and each share), and the **Storage Pool** with expandable **Drives**, **Pool Options**, and **Dataset Options** panels.

![Custom Setup — Summary](images/sss-custom-05-summary-02bac1e9a3.png)
<!-- SCREENSHOT: The Custom Summary step with all columns populated and at least one collapsible panel (e.g. "Drives" or "Pool Options") expanded, plus the orange data-loss warning banner and the Complete Setup button. -->

The same data-loss warning appears at the bottom. Click **Complete Setup** when you are satisfied.

---

### Applying the Configuration

*"Setting Up Server"*

The wizard now applies everything, showing a live checklist. Each row displays ✔ when complete, ◉ while running, and ✖ if it fails.

![Applying the configuration](images/sss-complete-progress-c793ca3f7e.png)
<!-- SCREENSHOT: The "Setting Up Server" screen mid-run: several steps ticked green, one step showing the active spinner, and the remaining steps greyed out as pending. -->

1. Storage Setup
2. SSH Security and Root Access
3. Clearing ZFS and Samba data
4. Server Name
5. Users and Groups
6. ZFS Storage
7. Storage Sharing
8. Samba Port
9. Snapshot tasks
10. Services and Storage

If you chose to wipe drives, an **Erasing Selected Drives** step is inserted. With **Full erase** selected you will see a warning: *"Every block on the selected drives is being overwritten. This normally runs for hours on large hard drives and cannot be interrupted safely — leave this page open until it finishes."*

**If a step fails**

The screen switches to **Setup failed.** and shows the reason. Two buttons appear:

| Button | What it does |
|---|---|
| **View Logs** | Opens the raw setup log so you can see exactly where it stopped |
| **Restart Services and Retry** | Restarts the server-side services and runs the setup again |

Setup can also finish successfully but with non-fatal problems. In that case a **⚠ N warnings** section lists them, with its own **View Logs** button. The server is usable, but read the warnings before you rely on it.

![Super Simple Setup — setup failed](images/sss-complete-failed-9ca00bbbd9.png)
<!-- SCREENSHOT: The "Setting Up Server" screen in its failure state: earlier steps ticked green, the failed step marked ✖, the "Setup failed." heading with the error message beneath it, and the View Logs and Restart Services and Retry buttons. A second capture of the ⚠ warnings list would also be useful. -->

![Super Simple Setup — setup log viewer](images/sss-setup-logs-aed5eb1580.png)
<!-- SCREENSHOT: The Setup Logs modal opened from View Logs, showing the raw setup output with the failing command visible. -->

> **Important:** If you changed the Server Name, the server reboots after setup to finalise the hostname change. This is normal — wait a minute and reconnect.

**When setup completes**

*"You now have a network attached server that you can start using immediately."*

*"Your setup is complete! You can now manage your backup tasks via the Backup Manager, configure additional systems with Setup More Storage Servers, or access advanced controls and monitoring through the Houston Command Center."*

Three buttons finish the flow:

| Button | What it does |
|---|---|
| **Return to Dashboard** | Closes the setup wizard and drops you back on the Storage Wizard dashboard |
| **Configure Backups** | Takes you to the Backup Manager |
| **Setup More Storage Servers** | Restarts the setup wizard for another server |

All three trigger the reboot first if you changed the Server Name.

![Setup complete — what happens next](images/sss-complete-next-steps-bf9f6faca8.png)
<!-- SCREENSHOT: The completed setup screen showing all steps ticked green, the success message, and the Return to Dashboard, Configure Backups and Setup More Storage Servers buttons. -->

---

## 7. Bulk Server Setup

If you are deploying several servers at once, use **Setup Multiple Servers** from Quick Actions.

*"Bulk Server Setup — Configure and deploy multiple servers at once."*

The first-run tour starts at **Add Server** and uses temporary examples. **Finish** or **Skip tour** removes the examples. Click **Add Server** to start your own batch. Once you enter the server address, SSH username and password or key, **Connect & Probe Disks** highlights the next step. Use **Back to Dashboard** at the upper left to leave setup.

![Bulk Setup tour highlighting Add Server](images/bulk-setup-tour-add-server-5260b95d24.png)

![Bulk Setup tour highlighting Connect & Probe Disks](images/bulk-setup-tour-probe-disks-2ddf8d48ef.png)

![Bulk Server Setup](images/bulk-setup-overview-1e11cdc721.png)
<!-- SCREENSHOT: The Bulk Server Setup page with three server cards added, the Import Template / Export Template buttons in the header, the "+ Add Server" dashed button, and the sticky action bar at the bottom showing the done / failed / currently-running counters. -->

**Global Defaults** (shown once you add more than one server) let you fill in values shared by every machine. The panel header spells out how it behaves: *"Overwrites every server in the batch; blank fields are left untouched."*

| Field | Purpose |
|---|---|
| **SSH Username** / **SSH Password** | Server login used for setup. Defaults to `root`. |
| **SMB Username** / **SMB Password** | The file-sharing account created on each server |
| **Authenticate with SSH private key** | Use a key instead of a password. Choose the key with **Browse…** and supply a **Key Passphrase** if the key has one. |
| **Quick-wipe drives that carry old partitions or signatures** | Clears leftover partition data before creating pools |
| **Snapshot History** | How many point-in-time copies each server keeps so a deleted or overwritten file can be recovered. Choose **Off**, **Minimal** (daily, kept 1 week), **Standard** (hourly 1 day, daily 1 week, weekly 1 month), **Extended** (hourly 2 days, daily 2 weeks, weekly 3 months), or **Maximum** (hourly 7 days, daily 1 month, weekly 1 year). Standard is the default. |

Click **Apply to all servers** to push the defaults into every server card in the batch. This overwrites whatever is already in those fields, so leave a field blank if you want to leave that field untouched on each server. The same Snapshot History choice is also available per server on each card, if one machine needs a different policy.

![Bulk Setup — Global Defaults](images/bulk-setup-global-defaults-4c6a2921c9.png)
<!-- SCREENSHOT: The Global Defaults panel showing the SSH and SMB username/password fields, the expanded "Advanced: Use SSH Key" section with the key path, Browse button and passphrase field, the quick-wipe checkbox, the Snapshot History dropdown, and the "Apply to all servers" button. -->

Use **+ Add Server** to add a card for each machine, and fill in whatever differs per server. A sticky action bar at the bottom tracks progress: total servers, how many are **done** (green), how many **failed** (red), and which one is currently running. **Parallel mode** is on by default and sets up several servers at once (three at a time); turn it off to go one at a time if you want to watch each server. Anything that fails can be retried on its own with **Retry Failed** once the batch finishes — you do not have to re-run the whole batch.

**Import Template** and **Export Template** let you save a bulk configuration to a JSON file and reuse it on your next deployment. **View Example Template** opens a worked example — *"Save this as a `.json` file, fill in your own values, then use Import Template."* — with **Copy JSON** and **Download Example** buttons so you have something to start from.

Each server is deployed in **Simple** or **Custom** mode. Simple asks only for a hostname and a share name and lays out the ZFS pool for you; Custom exposes pool layout, datasets, users, groups, and Samba shares, the same as the single-server custom wizard.

After the first deployment check, field errors update as you type. SMB passwords need at least 8 characters, including an uppercase letter, a number and a special character. Update the confirmation to match.

![Review the servers before confirming Deploy All](images/bulk-setup-deploy-confirm-93f37af989.png)

A server that fails to probe is skipped rather than blocking the batch — the rest still deploy, and the failed ones can be fixed and retried on their own with **Retry Failed**.

---

## 8. Server Management

Open a server's management page from the Dashboard by hovering its row in **Saved Servers** and clicking the **gear icon**, or by double-clicking the row. The header shows the server name, `username@host · ip`, and a status dot — green when online, grey when offline.

![Server Management](images/server-management-overview-6c656c65b6.png)
<!-- SCREENSHOT: The Server Management page for a connected server, showing the header with the name, username@host · ip subtitle and green status dot, the Edit and Refresh buttons, the full six-tab bar, and the Storage tab content. -->

| Control | Purpose |
|---|---|
| **Edit** | Switch into edit mode so fields become editable |
| **Cancel** | Leave edit mode |
| **Refresh** | Re-probe the server for its current state |

When you open the page it probes the server and shows *"Probing server…"*. If the probe fails you get the reason and a **Retry** button. If the server is rebooting after a hostname change, the tabs grey out and you see *"Server is rebooting… Waiting for `<name>` to come back online"* until it returns.

### Destructive Changes and Admin Access

Anything that removes or overwrites something already on the server is treated as a destructive change and asks for your admin password again before it runs:

> **Confirm Admin Password** — *"This change removes or overwrites something already on the server, so it needs your admin password again."*

The password is checked against the server itself, not against anything cached locally. Once it is accepted, admin access stays unlocked for **five minutes** so a run of related edits does not prompt you over and over. While it is unlocked an amber **Admin unlocked `<time remaining>`** badge sits in the page header — hover it for *"Destructive actions will run without asking again for `<time>`. Click to lock now."* Click the badge to lock it again immediately.

![Confirm Admin Password](images/server-manage-admin-gate-e940516038.png)
<!-- SCREENSHOT: The Confirm Admin Password modal with its explanation text, the Admin Password field, the "Verified against the server itself. Stays valid for 5 minutes." note, and the Cancel / Confirm buttons. -->

![Admin unlocked badge](images/server-manage-admin-unlocked-1ccf3d8744.png)
<!-- SCREENSHOT: Close crop of the Server Management header with the amber "Admin unlocked 4m 32s" badge and its open-padlock icon sitting beside the Edit and Refresh buttons. -->

The changes that trigger the prompt are:

| Area | Actions |
|---|---|
| **Storage** | Create a storage pool (erases the selected disks), add a vdev, attach / detach / offline / replace a disk, destroy a dataset, destroy or roll back a snapshot |
| **Users & Groups** | Delete a user, change a user password, delete a group |
| **Samba** | Change or remove a share, change global Samba settings, change a Samba user password |
| **Server** | Apply staged server configuration changes |

### Servers Added for Backups Only

A server added with **Connect for Backup Only** has no administrator credential stored on this computer, so there is nothing for this page to manage. Instead of the tabs you get:

> **You don't have admin access to this server** — *"This server was added for backups only, so no administrator password is stored on this computer. Backups to `<share>` work normally, but its storage, users, and shares can only be changed by whoever administers it."*

If you do have the admin login, **Add Admin Credentials** promotes the entry to a fully managed server.

![Server Management — backup-only server](images/server-manage-backup-only-cd1b1027a7.png)
<!-- SCREENSHOT: The Server Management page for a backup-only server: no tab bar, the "You don't have admin access to this server" card with its explanation, and the Add Admin Credentials button. -->

### The Tabs

Six tabs cover the whole server:

| Tab | What it shows |
|---|---|
| **Connection** | How *this app* reaches the server: Nickname, Host, Hostname, IP Address, the **Admin Login** (username and password), and the **Samba Share** details (share name, SMB username, SMB password) |
| **Network** | Hostname, every interface's IP address, DNS servers, **VPN Tunnels (WireGuard)**, and a **Backup Topology** map for this server |
| **Storage** | The ZFS pool and dataset layout with capacity. A link to **Advanced Storage Management (Houston) →** opens the server's full ZFS tools. |
| **Users & Groups** | System accounts and groups, with controls to add and remove them |
| **Samba** | Shares, their paths and access, plus per-user Samba passwords |
| **System** | OS and uptime, CPU model and core count, memory used and free, and a status dot for each detected service |

### Staged Changes

Editing here does not take effect immediately. As you change fields, a **Staged Changes** panel slides in from the right listing every pending edit with its old and new value, and a tag showing whether it applies **locally** (saved on this computer, such as a nickname or stored password) or on the **server** (such as the hostname).

Passwords are masked in the panel. Click the **✕** on any entry to drop that one change, then **Save N Changes** to apply the rest together, or **Discard All** to abandon them.

> **Important:** Changing the **Hostname** is a server-side change. The server reboots to finalise it, and the page waits for it to come back.

### VPN Tunnels

The **Network** tab lists each WireGuard interface with a **Connected** or **No handshake** badge, its listen port, the peer endpoint, and Rx/Tx byte counters. **Manage** opens the tunnel modal, **New Tunnel** starts pairing, and **Remove** (visible in edit mode) tears a tunnel down.

If the server does not have WireShield, you will see *"WireShield is not installed on this server."*

> **Tip:** WireShield tunnels can be created and managed from **Server Management → Network** as well as from inside a backup task. See [Off-Site Backups with WireShield](#14-off-site-backups-with-wireshield).

---

## 9. Manage Connections — The Credential Vault

Reached from **Manage Connections** on the Dashboard's Saved Servers card.

*"Manage saved server logins. Stored securely on this device."*

![Manage Connections — credential vault](images/manage-connections-2b9e13a045.png)
<!-- SCREENSHOT: The Manage Connections page showing the four summary counters across the top, the search box and the All / Active / Stale / Orphaned filter buttons, and two host groups expanded with several credential rows each. -->

Four counters sit at the top:

| Counter | Meaning |
|---|---|
| **Total Saved Logins** | Every credential stored |
| **Unique Hosts** | How many distinct servers |
| **Active (<30d)** | Used within the last 30 days |
| **Stale (30+d)** | Not used in over 30 days |

Search by host, username, or label, and filter by **All**, **Active**, **Stale**, or **Orphaned**. Credentials are grouped by host, with a reachability indicator per host and a per-credential status. Hosts added for backups alone carry the same **Backup only** badge you see on the Dashboard. The **⋯** menu on each row lets you manage that individual login.

**Clean N Stale** removes every credential that has not been used in 30 days or more.

> **Note:** Credentials never leave your computer. They are stored locally and used only to connect to your servers.

---

## 10. The Backup Manager

Open the Backup Manager from **Manage Backups** on the Dashboard, or **Backup Manager** in the menu. The first time you open it you see a welcome screen: *"Welcome to the Backup Manager."*

![Backup Manager welcome screen](images/backup-manager-welcome-81d0314d23.png)
<!-- SCREENSHOT: The first-run Backup Manager welcome screen with the "Welcome to the Backup Manager" heading and its getting-started content. -->

The Backup Manager has two tabs, and understanding the difference is the key to the whole product:

| Tab | What it backs up | Where the schedule lives |
|---|---|---|
| **Local Backups** | Folders on **this computer** → a Samba share on your server | On this computer (cron on Linux, Task Scheduler on Windows, a LaunchDaemon on macOS) |
| **Remote Backups** | Data **on the server** → another server, a cloud provider, or another dataset | On the server (Task Scheduler) |

Use **Local Backups** to protect the laptop or workstation you are sitting at. Use **Remote Backups** to protect the server itself — including sending copies off-site.

A **Dashboard** button returns you to the main dashboard, and a gear icon opens Settings from either tab.

![Backup Manager tab bar](images/backup-manager-tabs-ae31b7e39c.png)
<!-- SCREENSHOT: Close crop of the Backup Manager header showing the Dashboard button, the Local Backups / Remote Backups segmented tab bar with Local active, the New Backup button on the right, and the Settings gear icon. -->

---

## 11. Local Backups — This Computer to the Server

On the **Local Backups** tab, click **New Backup** to open the four-step wizard.

### Step 1: Create Backup Task

*"Choose the folders you want to back up, pick a schedule, and we'll handle the rest."*

| Control | What to do |
|---|---|
| **Back Up Location** | Choose the destination share, shown as `\\ServerName\ShareName`. Click the refresh icon if your share is not listed yet. |
| **Schedule Type** | **Simple** gives every folder the same schedule. **Custom** gives each folder its own. |
| **Backup Interval** (Simple only) | **Hourly**, **Daily**, **Weekly**, or **Monthly**. Non-hourly schedules start at 12:00 AM (midnight). |
| **Folder Selection** | Click the **+** button and pick a folder to back up. |

In **Custom** mode each folder gets a calendar button so you can set its schedule individually.

![Local backup — Create Backup Task](images/local-backup-01-create-task-6e61f8a146.png)
<!-- SCREENSHOT: The Create Backup Task step showing the Back Up Location dropdown (\\Server\Share) with its refresh icon, the Simple/Custom Schedule Type toggle, the Backup Interval dropdown, and two or three selected folders in the list with their name inputs, calendar and remove buttons. -->

Selected folders appear in a list. For each one you can type a friendly **backup name**, see the source path, open the **schedule editor**, or **remove** it.

The wizard prevents overlapping selections:

- *"This path is already added."*
- *"A subfolder of this folder is already added. Please remove it first."*
- *"A parent folder is already added. You cannot add a subfolder."*

> **Tip:** The file picker may open on a different monitor than the app window. If clicking **+** appears to do nothing, check your other screens.

**Next** stays disabled until at least one folder is selected.

### Step 2: Samba Login

*"Enter the Samba username and password for the backup share. If stored credentials are found, they'll be filled in automatically."*

The destination is shown as `\\ServerName\Share`. Enter the **Username** and **Password** for the Samba account that has write access to that share — this is the User Name and Password you created during Super Simple Setup.

If the credentials are wrong you will see *"Invalid credentials. Please check your username and password."*

![Local backup — Samba Login](images/local-backup-02-samba-login-f14548c55d.png)
<!-- SCREENSHOT: The Samba Login step showing the lock icon and heading, the "Destination: \\ServerName\Share" line, the Username and Password fields with the eye toggle, and the credential-storage note. A second variant with the red "Invalid credentials" banner would be useful. -->

> **Note:** Your login details are stored securely on this computer and are used only to connect to the server during backups.

### Step 3: Summary

*"Review your backup configuration below. Click Next to proceed or Back to make changes."*

The screen lists the **Backup Location** and every **Backup Task** with its source folder, frequency, and next start time.

![Local backup — Summary](images/local-backup-03-summary-1ef58c007c.png)
<!-- SCREENSHOT: The Summary step showing the Backup Location line and the scrollable list of task cards, each with Source, Frequency and Starts values. -->

![Local backup — Summary on macOS](images/local-backup-03-summary-macos-5e3b2b168f.png)
<!-- SCREENSHOT: The same Summary step captured on macOS, showing the first-run admin-password notice, the permission notice, and the amber "Full Disk Access required" box with its Open Full Disk Access settings button and the StorageWizardBackup path. -->

Platform-specific notices appear here:

- **Linux:** *"On Linux, if this is your first backup, you will be prompted for your admin password to set up the server connection."*
- **macOS (`.dmg` installs, first backup only):** *"On macOS, the first backup installs a background service so your backups keep running when you're signed out. You'll be asked for your admin password once."* If you installed with the `.pkg`, this step already happened during installation and you will not be asked again.
- **macOS (all installs):** *"macOS will ask for permission when you click Next."*
- **macOS (protected folders only):** A **Full Disk Access required** box appears if a folder you chose is one macOS locks down — Desktop, Documents, Downloads, iCloud Drive, your Photos library, or an external volume under `/Volumes`.

The next section explains each of the macOS prompts in the order you will see them.

### What macOS Asks For (macOS only)

Four separate things happen on macOS, and they are easy to confuse because they all look like permission prompts. Only the last one has to be done by hand, and skipping it is the single most common reason scheduled backups silently stop working.

#### 1. Your admin password

The first time you create a Local Backup on a `.dmg` install, the app installs the background backup service, which needs administrator rights.

![macOS admin password prompt](images/local-backup-macos-admin-password-106c344276.png)
<!-- SCREENSHOT: The macOS authentication dialog reading "osascript wants to make changes. Enter your password to allow this." over the wizard's Congratulations step. -->

The dialog is titled **osascript** rather than 45Drives — that is macOS naming the helper the installer runs, and it is expected. Enter your password and click **OK**. This is asked once; later backups do not repeat it. If you installed with the `.pkg`, the service was installed by the installer and you will not see this at all.

#### 2. "Background Items Added"

Right after the background service is installed — during the `.pkg` install, or at your first backup if you used the `.dmg` — macOS shows a notification in the corner of the screen.

![macOS Background Items Added notification](images/local-backup-macos-background-items-a860c40108.png)
<!-- SCREENSHOT: The macOS "Background Items Added" notification reading "Software from 'Protocase Incorporated' added items that can run in the background." -->

It reads *"Software from 'Protocase Incorporated' added items that can run in the background."* **Protocase Incorporated is the correct name** — Protocase is 45Drives' parent company and the certificate the app is signed with, so the notification will not say 45Drives. Nothing is required of you; the notification is informational and disappears on its own. The item it refers to is the backup service, and you can see it listed under **System Settings → General → Login Items & Extensions**.

#### 3. "Would like to access files on a network volume"

When you click **Next** on the Summary step, the app deliberately reaches for the backup share and for each folder you chose. That makes macOS raise its permission prompts there and then, while you are sitting in front of the wizard.

![macOS network volume permission prompt](images/local-backup-macos-access-volume-feb727c295.png)
<!-- SCREENSHOT: The macOS TCC prompt reading "45Drives-Storage-Wizard.app would like to access files on a network volume." with Don't Allow and Allow buttons. -->

Click **Allow**. Backups cannot write to the server without it. You may also see prompts for Desktop, Documents or Downloads if you selected folders there; click **Allow** on each.

These are asked up front on purpose. If they were left until the first scheduled backup, that backup would run with nobody signed in, macOS would have no one to ask, and it would quietly refuse instead of prompting.

This grant is recorded under **System Settings → Privacy & Security → Files and Folders**, *not* under Full Disk Access — allowing it does not tick anything in the Full Disk Access list, and that is expected rather than a failure.

#### 4. Full Disk Access — the one you must turn on yourself

This step is only needed when a backup source lives in a folder macOS protects: Desktop, Documents, Downloads, iCloud Drive, your Photos library, or an external volume under `/Volumes`. A backup of any other folder needs nothing here.

**macOS provides no way for an application to ask for Full Disk Access.** There is no prompt, and no amount of clicking **Allow** elsewhere will grant it. It has to be switched on manually, once.

![macOS Full Disk Access list](images/local-backup-macos-FDA-2960fb09a1.png)
<!-- SCREENSHOT: System Settings → Privacy & Security → Full Disk Access with StorageWizardBackup highlighted in the list and its toggle switched on — the state you are aiming for. -->

`StorageWizardBackup` appears in the Full Disk Access list on its own, **with the toggle off**. The backup service checks its own permission each time it wakes, and that check is what makes macOS list it. Seeing the entry there does not mean it has been granted — you have to flick the switch. The screenshot above shows the finished state, with the switch on.

If a grant is needed, the **Congratulations** step at the end of the wizard says so and offers the same **Open Full Disk Access settings** button, so you are told before you leave the wizard rather than finding out from a failed backup.

1. Click **Open Full Disk Access settings**. This opens the correct System Settings pane and reveals the service in Finder.
2. Find **StorageWizardBackup** in the list and turn its toggle **on**.
3. If it is not listed, drag it in from the Finder window that opened, or click **+** and press **⌘⇧G** to paste the path shown in the wizard: `/Library/Application Support/45Drives/Houston/bin/StorageWizardBackup`.

> **Why this matters:** backups you run yourself from inside the app may succeed without this, because they inherit the app's own permissions. Scheduled backups do not — they run as a background service with no one signed in, macOS cannot display a prompt to anybody, and the copy fails with a permission error. If your source folders are protected ones, grant Full Disk Access before you rely on the schedule.

### Step 4: Congratulations

*"Complete! Your Backup Plan is Now Active."*

All tasks are configured and your data is now protected by scheduled backups.

![Local backup — Congratulations](images/local-backup-04-complete-4147bfc255.png)
<!-- SCREENSHOT: The completion step showing the ticked progress steps, the "Complete! Your Backup Plan is Now Active." message, and the "Go to Dashboard" and "Go To Backup Manager" buttons. -->

On macOS, if any folder you chose is one macOS protects and the backup service has not been granted Full Disk Access yet, this step also carries a **One more step — turn on Full Disk Access** notice with the same button described above. It is the last reminder you get before you leave the wizard, so deal with it now rather than discovering it from a backup that never ran.

![Local backup — Congratulations on macOS](images/local-backup-04-complete-macos-dabc76845e.png)
<!-- SCREENSHOT: The same completion step on macOS with the amber "One more step — turn on Full Disk Access" panel, its Open Full Disk Access settings button, and the StorageWizardBackup path. -->

> **Important:** Backups require both this computer and the backup server to be powered on at the scheduled times. A laptop that is asleep will not back up.

| Button | Destination |
|---|---|
| **Go to Dashboard** | The main dashboard |
| **Go To Backup Manager** | The task list |

### Managing Local Backup Tasks

The Local Backups tab shows a table of every task. The columns are **Name**, **User** (the Samba account), **Source**, **Destination**, **Freq**, **Status**, **Last Run**, **Next Run**, and an **Enabled** toggle. Drag the divider between two column headers to resize a column, and tick the checkbox in the header row to select every task at once.

Select one or more tasks to enable the action buttons:

![Local Backups task list](images/local-backup-task-list-78d08289c2.png)
<!-- SCREENSHOT: The Local Backups tab with four or five tasks listed, one row selected so the Run Now / View-Restore / Edit / Logs / Delete action buttons are enabled, and the Refresh icon visible. -->

| Action | Description |
|---|---|
| **Run Now** | Runs the selected backup immediately instead of waiting for the schedule |
| **Stop Run** | Replaces **Run Now** while a selected task is copying. Available on Windows, macOS, and Linux. |
| **View/Restore** | Browses the files inside a backup and restores individual files or whole backups |
| **Edit** | Changes a task's name, source folder, schedule, or credentials. Enabled when exactly one task is selected. |
| **Logs** | Opens that task's run history |
| **Delete** (trash icon) | Removes the task |
| **Refresh** | Re-reads tasks from the system |

On Windows, changing only the name, source folder, or Samba login leaves the scheduled trigger and its saved Windows sign-in untouched. Changing the schedule enables **Windows Password**. Password-backed tasks need your PC sign-in password again, not your PIN or Samba password. If the field is optional, leave it blank unless Windows rejects the update. Storage Wizard does not save your Windows password.

After a schedule edit, **Frequency** and **Next Run** update when the app reads the saved task back from the system. If you see an error, click **Refresh** to check the registered schedule before relying on the next run.

A running task also gets its own stop button in its row — hover it for *"Stop this run"*. Either way you are asked to confirm: *"Stopping now keeps whatever has already been copied; the next run picks up where this one left off."* A stopped task is reported as **Cancelled**, not **Failed**, so it does not count against your failure total.

When no tasks exist you will see *"No backup tasks found"* and *"Click New Backup above to create your first backup task."*

While backups run, a progress panel appears at the bottom: *"N backups in progress"*. On Windows, scheduled backups and **Run Now** first scan for new and changed files. This adds a scan before copying but excludes unchanged files from the total. The bar estimates overall progress from Robocopy's writes across all workers. File counts show files reported by Robocopy, not verified copies. Speed and time remaining are estimates. If Windows cannot report a size or rate, the bar may stay animated. Only a successful finish reaches 100%. Check **Last Run** and the task log for the final result. Click the ✕ on a finished row to dismiss it.

In **View/Restore**, select at least one file to enable **Delete**. Confirming permanently removes the entire backup from the server, including unchecked files. It does not delete local source files or remove the scheduled task. The next run can recreate the backup.

Deletion can stop partway through if a folder is in use or the server denies access. Close files open on the share, check the server user's delete permissions, then reopen **View/Restore** before retrying. If the backup marker is missing, Windows can remove only empty folders along the saved backup path.

If Windows cannot start the progress helper, the task runs Robocopy directly and logs a warning. In this mode, **File progress** refers to the current file, not the entire backup.

![Local backup progress panel](images/local-backup-progress-1febdeb18c.png)
<!-- SCREENSHOT: The bottom progress panel showing two or three running backups, each with its name, a partially-filled progress bar, a percentage, and the ✕ dismiss button. Include one row with the indeterminate animated bar if possible. -->

---

## 12. Remote Backups — Server-Side Scheduled Tasks

Switch to the **Remote Backups** tab. These tasks run **on the server**, so they keep going whether or not your computer is on. This is where you set up server-to-server replication, cloud backups, and off-site copies.

### Two Toolbars

This tab shows two rows of controls, and knowing which is which saves confusion. The top row belongs to the desktop app. The row beneath it belongs to the Task Scheduler running on the server, displayed inside the app window.

| Toolbar | Controls |
|---|---|
| **Top (desktop app)** | **Dashboard**, the **Local Backups** / **Remote Backups** tabs, the server dropdown, **Connect**, **Disconnect**, **Forget**, a three-segment **Backups / Restore / Snapshots** view switcher, and a **gear** at the far right |
| **Below it (Task Scheduler)** | **New Backup**, **Delete Tasks**, **Refresh**, a **gear**, and the **notification bell**. Selecting a task adds **Run Now**, **Stop**, **Logs**, **Edit**, and **Delete** to the left of this row. |

The **Backups / Restore / Snapshots** switcher stays greyed out until you are connected, and it only appears on the Remote Backups tab. On the Local Backups tab, that spot holds the **New Backup** button instead.

> **Important:** Both rows have a gear icon and they open different things. The **top** gear opens the desktop app's Settings — saved servers, display, connection, and log retention. The **lower** gear, beside the refresh icon, opens [Remote Backup Settings](#remote-backup-settings) with the retry and status-refresh options.

![The two Remote Backups toolbars](images/remote-two-toolbars-aa211bb2e7.png)
<!-- SCREENSHOT: The top of the Remote Backups tab with both rows visible and each gear icon called out — the upper row showing Dashboard, the two tabs, the server dropdown, Connect / Disconnect / Forget and Restore / Snapshots / gear, and the lower scheduler row showing New Backup / Delete Tasks / refresh / gear / bell. -->

### Connecting to a Server

| Control | What to do |
|---|---|
| **Select Server…** | Pick your server. Favorites appear in their own group above discovered servers. |
| **Connect** | Signs in and loads the server's backup tasks |
| **Disconnect** | Ends the session |
| **Forget** | Deletes the saved credential for this server |

![Remote Backups — connecting to a server](images/remote-connect-server-02c15412d2.png)
<!-- SCREENSHOT: The Remote Backups toolbar with the "Select Server…" dropdown open, showing a Favorites group above a Discovered group, and the Connect / Disconnect / Forget buttons beside it. -->

Clicking **Connect** opens a login dialog asking for **Username** and **Password**. You can also tick **Authenticate with SSH private key** and supply a key path and optional **Key Passphrase**.

![Server login dialog](images/remote-server-login-modal-34d88a2cbc.png)
<!-- SCREENSHOT: The server login modal showing the Username and Password fields and the "Authenticate with SSH private key" section expanded with the key path field, Browse button and Key Passphrase field. -->

If no server is selected you will see *"Select a server above to view remote backups."*

> **Tip:** Turn on **Auto-connect favorites** in Settings → Network → Connection and your favourite server will connect the moment you pick it.

### The Backup Task List

Once connected, the server's backup tasks load into a table:

| Column | Contents |
|---|---|
| **Name** | The task name |
| **Type** | **Server-to-Server**, **Cloud Backup**, or **ZFS to ZFS Backup** |
| **Details** | Two lines showing **Source** and **Dest** paths |
| **Schedule** | A plain-English description of when it runs, or **—** if unscheduled |
| **Status** | A coloured dot — blue while running, red on failure, green on success, grey otherwise |
| **Last Run** | The last completion time, or *"Running now…"* |
| **Enabled** | A toggle that turns the schedule on or off. Disabled for tasks with no schedule. |

The footer summarises the list — for example *"6 tasks · 1 running · 2 disabled"*.

![Remote backup task list](images/remote-task-list-8e7016c336.png)
<!-- SCREENSHOT: The populated remote task table showing all columns — Name, Type badges (Server-to-Server, Cloud Backup, ZFS to ZFS Backup), the two-line Source/Dest details, plain-English Schedule text, coloured Status dots including one blue running task, Last Run values, and the Enabled toggles — with the footer summary line visible. -->

When there are no tasks: *"No remote backup tasks found"* and *"Click New Backup above to create one."*

![Remote backups — empty state](images/remote-task-list-empty-76a570c4d1.png)
<!-- SCREENSHOT: The empty-state panel with the "No remote backup tasks found" heading and the "Click New Backup above to create one." hint. -->

### Creating a Backup Task

Click **New Backup**. The **Create Backup Task** screen has two columns: parameters on the left, schedule on the right.

![Create Backup Task](images/remote-create-task-52ee620350.png)
<!-- SCREENSHOT: The Create Backup Task screen in its two-column layout — left column with Task Name filled in and the Task Template dropdown open showing all three options, right column with the Schedule Task panel. -->

**Task Name** — letters, numbers, and underscores. Spaces are converted to underscores when you save. Names must be unique; the field turns red with a warning icon if the name is taken or invalid.

**Task Template** — choose the kind of backup you want.

### Choosing a Backup Type

| Type | Use it when | What it does |
|---|---|---|
| **File Copy / Sync (Rsync)** | Copying files to or from another server | Transfers files over SSH. Works with any Linux target, including one reached through a WireShield tunnel. |
| **Cloud Backup** | Sending data to a cloud provider | Syncs to Dropbox, Google Drive, S3, B2, Azure, and more, using a saved Cloud Account. |
| **ZFS Backup (Server-to-Server)** | Both servers use ZFS | The fastest and most faithful option. Only appears when local ZFS pools exist. |

Below the template selector, the **Parameters** section changes to match your choice. Each type presents its own set of cards.

#### Parameters — File Copy / Sync (Rsync)

**What do you want to copy?** — *"Choose a folder stored on this server that was created by a client backup. This is the backed-up copy of your files, not your live PC."*

| Field | What to do |
|---|---|
| **From (Source)** | A dropdown of folders your desktop app has already backed up to this server. A note reads *"Showing directories backed up to this server from your desktop app (SMB user: `<name>`)"*, and a line below shows the **Scope**, **Full Path**, and **User**. |
| **Enter path manually instead** | Tick this to swap the dropdown for a free-text path field. In manual mode the source must end with `/`. |
| **To (Target)** | Where the copy lands. End the path with `/` to copy the folder's *contents*, or leave it off to copy the folder itself. |

While the folder list loads you see *"Discovering your folders…"*. If discovery fails, the error appears with *"You can still type a path manually below."* and a **Retry** button.

![Rsync task parameters](images/remote-params-rsync-f55be0e60f.png)
<!-- SCREENSHOT: The Rsync Parameters cards — "What do you want to copy?" with the From (Source) dropdown populated and the Scope / Full Path / User line beneath it, the To (Target) path field, and the "Copy to another server (optional)" card below showing the Server address, User and Password fields with the Connect Off-Site Server and Test Connection (SSH) buttons in its header. -->

**Copy to another server (optional)** — *"Leave 'Server address' empty to copy on this machine."*

| Field | What to do |
|---|---|
| **Server address** | The destination server's hostname or IP — for example `backup.example.com` or `10.0.0.5`. Leave blank for a local copy. |
| **User** | The SSH account. Defaults to `root`. Disabled until you enter a server address. |
| **Password** | That account's password, with an eye icon to reveal it. Disabled until you enter a server address. |

Two buttons sit in this card's header:

| Button | What it does |
|---|---|
| **Connect Off-Site Server** | Opens WireShield to build an encrypted tunnel to a server at another location |
| **Test Connection (SSH)** | Verifies the credentials. Reads **Testing…** while it runs. |

The first time you point a task at a tunnelled server, a **First-time setup** panel asks for that account's password so the two servers can exchange SSH keys — *"This is a one-time step — your servers will use SSH keys for all future connections."* Until it completes, the card footer warns *"SSH login must be configured before remote copies can work."*

#### Parameters — Cloud Backup

**What do you want to copy?** — the same folder picker as Rsync, labelled **Local folder**, with the same manual-path checkbox and *"Discovering your folders…"* / **Retry** behaviour.

**Choose your cloud account** — *"Pick an existing account or add a new one."* Pick a saved account from the **Cloud account** dropdown and its provider logo appears beside it. **Add/Manage Cloud Accounts** opens the [Cloud Accounts](#13-cloud-accounts) screen.

**How should we transfer?** — three radio options:

| Option | Behaviour |
|---|---|
| **Copy** | Add/update files; don't delete at destination |
| **Sync** | Make destination match source (may delete extras) |
| **Move** | Copy then remove from source after success |

> **Warning:** **Sync** deletes files at the destination that no longer exist at the source, and **Move** removes them from the source after a successful transfer. Use **Copy** unless you specifically want that behaviour.

**Where do you want to copy it to?** — *"Choose where it will live in the cloud."* Type the **Cloud folder** path inside the selected account, for example `my-bucket/backups/`.

![Cloud Backup task parameters](images/remote-params-cloud-ac6761e84c.png)
<!-- SCREENSHOT: The Cloud Backup Parameters cards stacked — "What do you want to copy?" with the Local folder dropdown, "Choose your cloud account" with an account selected and its provider logo plus the Add/Manage Cloud Accounts button, "How should we transfer?" with the three Copy / Sync / Move radio tiles and their descriptions, and "Where do you want to copy it to?" with the Cloud folder field filled in. -->

#### Parameters — ZFS Backup (Server-to-Server)

When you pick the ZFS template, an information panel explains:

> **ZFS Backup** uses ZFS replication to send only the changes (incremental snapshots) since the last backup — much faster than copying everything each time. It also preserves exact file permissions, timestamps, and metadata. Recommended when both servers use ZFS storage.

![ZFS Backup information panel](images/remote-task-type-zfs-info-68e33bb90e.png)
<!-- SCREENSHOT: The blue "ZFS Backup" information callout shown after selecting the ZFS template, with its full explanatory text. -->

**Which folder do you want to back up?** — *"Pick the ZFS pool and dataset (folder) on this server that you want to protect."* Choose a **Pool**, then a **Dataset (Folder)**.

**Where should the backup go?** — *"Enter the backup server details and pick the destination ZFS pool and dataset."* Fill in **Server address**, **User**, and **Port**, then choose the **Destination Dataset**. This card carries the same **Connect Off-Site Server** and **Test Connection (SSH)** buttons in its header.

![ZFS task parameters](images/remote-params-zfs-33a5295797.png)
<!-- SCREENSHOT: The ZFS Parameters cards — "Which folder do you want to back up?" with the Pool and Dataset (Folder) dropdowns, and "Where should the backup go?" with the Server address / User / Port fields, the Destination Dataset picker, and the Connect Off-Site Server and Test Connection (SSH) buttons in the header. -->

> **Tip:** If the destination server is at another location, use the **Connect Off-Site Server** button to set up a WireShield link first. See [Off-Site Backups with WireShield](#14-off-site-backups-with-wireshield).

### Setting the Schedule

The right-hand **Schedule Task** panel controls when the task runs.

**Backup Frequency** — **hourly**, **daily**, **weekly**, or **monthly**.

All four fields are always on screen. The ones that do not apply to the frequency you picked are greyed out rather than hidden, so you can see at a glance which parts of the start time actually matter:

| Frequency | Editable fields | Greyed out |
|---|---|---|
| **Hourly** | Start Hour (0–23), Start Minute (0–59) | Start Day, Start Month |
| **Daily** | Start Day (1–31), Start Month (1–12), Start Hour, Start Minute | — |
| **Weekly** | Weekday (Sun–Sat), Start Hour, Start Minute | Start Month |
| **Monthly** | Start Day (1–31), Start Month (1–12), Start Hour, Start Minute | — |

On the weekly frequency, the **Start Day** number box is replaced by a **Weekday** dropdown. For daily and monthly schedules the day and month set the *first* run; the task repeats from there.

A preview below the fields confirms your choice in plain language — for example *"Will run backup starting on August 27th at 11:00, every day at 11:00."* — above a **Start date/time** line giving the exact first run.

An interactive month calendar highlights the days the task will run in green. Use the **Prev** and **Next** buttons to look ahead.

New tasks default to **hourly**, starting at the top of the next hour.

![Schedule Task panel with calendar preview](images/remote-schedule-calendar-99ce9bd289.png)
<!-- SCREENSHOT: The Schedule Task panel with Backup Frequency set to Daily, all four of Start Day / Start Month / Start Hour / Start Minute filled in and active, the Start date/time line and the plain-English preview below them, and the month calendar with the matching days highlighted green and the Prev / Next buttons visible. The Hourly variant, with Start Day and Start Month greyed out, is already visible in remote-create-task.png. -->

> **Note:** If you pick a day that does not exist in a given month (for example the 31st in February), you will see *"Selected day is invalid for this month. Adjusted to last valid day."*

Click **Create Task** to save. The button reads **Creating…** while it works.

### Running, Stopping, and Watching Progress

Select a task in the list to enable the action buttons.

| Button | Behaviour |
|---|---|
| **Run Now** | Confirms *"Do you wish to run this task now?"*, then starts the task immediately. Status changes to running and Last Run shows *"Running now…"*. |
| **Stop** | Only appears for a running task. Confirms *"Do you wish to stop this task now?"* |

![Run Task confirmation](images/remote-run-now-confirm-475328696a.png)
<!-- SCREENSHOT: The "Run Task" confirmation dialog with the text "Do you wish to run this task now?" and its confirm / cancel buttons. -->

When a task finishes you get a notification:

- **Task Successful** — *"Task `<name>` completed."*
- **Task Failed** — *"Task `<name>` failed (exit code X)."*

While tasks are running, a progress strip appears at the bottom of the list: *"N backups in progress"*, with a progress bar per task showing a phase label and percentage — for example *"Uploading — 45.3%"*. Tasks that cannot report a percentage show an animated bar and *"Running…"*.

![Remote backup progress strip](images/remote-progress-strip-b6584da3a0.png)
<!-- SCREENSHOT: The "N backups in progress" strip at the bottom of the remote task list, showing one task with a phase label and percentage (e.g. "Uploading — 45.3%") and another with the indeterminate animated bar reading "Running…". -->

### Editing, Disabling, and Deleting Tasks

**Edit** opens **Edit Backup Task** with the task's current settings. If guided tours are enabled, the first walkthrough highlights the backup name, source folder, schedule, Samba credentials, and **Save Changes**. **Finish** closes the tour without saving. Select **Save Changes** to apply your edits.

**Enabled toggle** turns a schedule on or off without deleting the task:

- Turning it on: *"Schedule Enabled — '`<name>`' schedule is now active."*
- Turning it off: *"Schedule Disabled — '`<name>`' will no longer run on schedule."*

**Delete** (trash icon) removes a single task after confirming *"Are you sure you want to remove this task? This cannot be undone."*

**Delete Tasks** switches the list into batch mode. Checkboxes replace the selection radio buttons and a header checkbox selects all. Choose your tasks and click **Delete (N)**. You will be asked to confirm: *"Are you sure you want to delete N tasks? This will stop and remove each task."* Progress is shown as *"Deleting (2/5)…"*, and the result is reported when it finishes.

![Batch delete mode](images/remote-batch-delete-78bcf8ba37.png)
<!-- SCREENSHOT: The remote task list in batch-delete mode showing per-row checkboxes, the select-all header checkbox, three rows ticked, and the "Delete (3)" button enabled. -->

### Viewing Logs

Select a task and click **Logs** to open its execution history — every run with its timestamp, status, and output. This is the first place to look when a backup fails.

![Remote task logs](images/remote-logs-44ce8a598f.png)
<!-- SCREENSHOT: The log viewer modal for a remote task showing several run entries with timestamps, status labels, and expanded command output including at least one failure. -->

### Remote Backup Settings

Click the gear icon in the **lower** toolbar — the Task Scheduler row, beside the refresh icon — to open **Settings**. Hovering it shows a **Settings** tooltip. (The gear at the far right of the *top* toolbar opens the desktop app's own Settings instead.)

![Remote backup settings](images/remote-settings-c160bbcc43.png)
<!-- SCREENSHOT: The remote backup Settings modal showing the Retry on Failure section with its two fields and the "Apply to Existing Backups" button, and the Status Refresh Fast / Normal / Slow presets with Normal selected. -->

**Retry on Failure** — *"If a backup fails, it can automatically try again before giving up."*

| Field | Range | Default |
|---|---|---|
| **Wait before retrying** | 1–300 seconds | 5 seconds |
| **Total attempts** | 1–10, including the first run | 3 |

Click **Save** to apply these to new backups. Existing backups keep their current settings until you click **Apply to Existing Backups**, which reports how many tasks were updated.

**Status Refresh** — *"How often the backup list checks for updates. Slower refresh reduces load on the server."*

| Preset | Refresh rate | When to use |
|---|---|---|
| **Fast** | Every 5 seconds | Best for watching a backup run |
| **Normal** | Every 15 seconds | Recommended for most setups |
| **Slow** | Every 30 seconds | Lightest load on the server |

Click **Close** when you are done.

---

## 13. Cloud Accounts

Before you can create a **Cloud Backup** task, you need a saved cloud account. Open **Cloud Accounts** from the task parameters.

The left panel, **Your accounts**, lists everything you have saved, with a provider logo, the account name, and the provider type. A search box filters the list. Click **Add** to create a new one.

The right panel starts with *"Select an account on the left to manage it, or click Add to create a new one."*

![Cloud Accounts](images/cloud-accounts-list-f2e294bece.png)
<!-- SCREENSHOT: The Cloud Accounts screen with the left "Your accounts" panel listing three saved accounts (each with its provider logo, account name and provider type), the search box and Add button, and the right panel showing the "Select an account on the left…" empty message. -->

### Supported Providers

**Quick sign-in (OAuth)** — *"These work with a quick sign-in."* They link with a browser sign-in and require no keys:

| Provider |
|---|
| **Dropbox** |
| **Google Drive** |
| **Google Cloud** |

**Advanced: more providers** — expand this section for providers that need credentials:

| Provider | Credentials you will need |
|---|---|
| **Microsoft Azure Blob** | Account name and key, or SAS URL |
| **Backblaze B2** | Account ID and application key |
| **Amazon S3** | Access Key ID, Secret Access Key, region |
| **Wasabi** | Access Key ID, Secret Access Key, endpoint, region |
| **Ceph** | Access Key ID, Secret Access Key, endpoint |
| **IDrive e2** | Access Key ID, Secret Access Key, endpoint |
| **Storj** | Access grant, or satellite address, API key, and passphrase |

![Choosing a cloud provider](images/cloud-accounts-choose-provider-7d7e4a6bb3.png)
<!-- SCREENSHOT: The "Choose a provider" step showing the three quick sign-in tiles (Dropbox, Google Drive, Google Cloud) with their logos, and the "Advanced: more providers" section expanded below showing the remaining provider tiles (Azure Blob, Backblaze B2, Amazon S3, Wasabi, Ceph, IDrive e2, Storj). -->

### Adding an Account with Sign-In (OAuth)

1. Click **Add**.
2. Under **Choose a provider**, pick **Dropbox**, **Google Drive**, or **Google Cloud**.
3. Under **Name your account**, type a name you will recognise — for example `Team-Drive` or `Marketing-Dropbox`.
4. Click **Authenticate with `<Provider>`**. A sign-in window opens. If it is slow to appear you will see *"Authenticating… A sign-in window should open shortly."*
5. Sign in and approve access. The button changes to **Reset OAuth** once linked.
6. Click **Save Account**.

Privacy Policy and Terms of Service links are provided beside the sign-in button.

![OAuth sign-in for a cloud account](images/cloud-accounts-oauth-d1809f324d.png)
<!-- SCREENSHOT: The "Connect your account" panel with Dropbox selected, the account name field filled in, the "Authenticate with Dropbox" button, the Privacy Policy and Terms of Service links, and the Save Account button. -->

> **Note:** If your browser blocks the pop-up, allow pop-ups for the app and try again.

### Adding an Account with Keys

1. Click **Add**, then expand **Advanced: more providers**.
2. Pick your provider and give the account a name.
3. Expand **Advanced** to reveal the parameter fields and fill in your credentials.
4. Click **Save Account**. **Clear** resets the form.

For S3-compatible providers, a **provider** dropdown selects the flavour — AWS, Wasabi, MinIO, Ceph, or Other — which sets the correct defaults.

### Editing and Removing Accounts

Select an account on the left. The right panel shows **Account details** (name and provider) and **Authentication**.

| Button | What it does |
|---|---|
| **Edit** | Unlocks the fields for changes |
| **Reconnect** | Re-runs the OAuth sign-in |
| **Reset OAuth** | Clears the stored token |
| **Save Changes** | Saves your edits |
| **Cancel Edit** | Discards changes |
| **Delete** | Removes the account |

Expand **Show parameters** to inspect or change the raw provider settings.

![Editing a cloud account](images/cloud-accounts-edit-1c41172fb0.png)
<!-- SCREENSHOT: A selected cloud account in edit mode showing the Account details fields, the Authentication section with Reconnect and Reset OAuth, the expanded "Show parameters" list, and the Save Changes / Cancel Edit / Delete buttons. -->

---

## 14. Off-Site Backups with WireShield

### What WireShield Does

WireShield builds a private, encrypted **WireGuard** tunnel between two servers at different locations. Once the tunnel is up, the remote server behaves exactly like a server on your local network — you point a backup task at its tunnel IP address and everything travels encrypted across the internet.

You need WireShield whenever the backup destination is **not** on the same local network.

Pairing uses a **6-character code**. One server creates the code, the other enters it, and the tunnel comes up. There are no long keys to copy and no configuration files to edit.

![WireShield simple view](images/wireshield-simple-view-6b19574782.png)
<!-- SCREENSHOT: The WireShield simple view showing the "Off-Site Connections" page heading, the collapsed "Connect to an Off-Site Server" panel, and the "Off-Site Connections" list below it with one green Connected row, its Manage button, and the Refresh button. -->

The page heading in this view is **Off-Site Connections**, with a gear icon in the header that opens WireShield's own settings. Everything you need is on this one page: a collapsible **Connect to an Off-Site Server** panel at the top, and the list of existing connections below it.

> **Note:** A small 45Drives coordination service acts as a matchmaker. It helps the two servers discover each other's public address and exchange keys, then steps out of the way. **Your backup data never passes through it** — traffic flows directly between your two servers. You do not need to configure anything about this service.

### Before You Start — Ports and Firewalls

Each tunnel listens on its own UDP port. WireShield assigns the first free port starting at **51820** and counting upward, so your first tunnel is usually 51820, the next 51821, and so on. Ports are reused when a connection is removed, so the number you are given will not always be the next one in sequence — the pre-flight check tells you exactly which port this tunnel will use.

WireShield tries to open that port automatically through your router using UPnP, which works on most home and office networks. If it cannot, an amber notice appears once you run [Check This Server](#check-this-server):

> **This server may not be reachable from the internet.** We could not open a path through your router automatically. If the other server is **not** on this same network, ask whoever manages your firewall or router to forward **UDP port `<port>`** to this server. Each tunnel requires its own port to be forwarded.
>
> You can still continue — pairing usually works without this when both servers are on the same local network.

The same notice stays visible on the connection-code and enter-a-code screens, so the port number is always in front of you while you pair.

**To forward the port manually:**

1. Log into your router's admin page (often `192.168.1.1` or `192.168.0.1`).
2. Find **Port Forwarding** or **NAT**.
3. Create a rule using the port number shown in the notice: external port **`<port>`**, internal IP **your server's LAN IP**, internal port **`<port>`**, protocol **UDP**.
4. Save and retry.

> **Tip:** Only **one** of the two servers needs to be reachable from the internet. If your office server has a forwarded port, the remote site can sit entirely behind NAT.

### Check This Server

Expand **Connect to an Off-Site Server** and click **Check This Server** before pairing. The button changes to **Checking…**, and a status word appears beside it:

| Status | Colour | Meaning |
|---|---|---|
| **Ready** | Green | This server can pair |
| **Needs Attention** | Amber | Something needs fixing first |

A detail box below the button explains the result. In the **Ready** state you will see one of two messages:

- *"Ready to pair. Your router allows the connection automatically — no setup needed."* — the best case; the port was opened for you.
- *"Ready to pair. WireShield will negotiate a path through your router during pairing, which works on most home and office networks."* — the port could not be opened in advance. The amber [port forwarding notice](#before-you-start--ports-and-firewalls) appears below this box with the exact UDP port to forward if pairing does not finish.

**Needs Attention** messages include:

| Message | What to do |
|---|---|
| *"Could not reach pairing coordinator"* | Check the server's internet connection and outbound firewall rules. |
| *"Pairing coordinator is rate-limiting requests"* | Wait a minute and check again. |
| *"This server is not enrolled with the pairing service"* | You can usually continue — WireShield registers the server automatically. |
| *"Could not determine public IP"* | The server cannot see its own public address. Check the internet connection. |
| A WireGuard kernel module message | WireGuard is not loaded on the server. Follow the hint shown in the message. |

![Check This Server result](images/wireshield-preflight-check-deb18a57c0.png)
<!-- SCREENSHOT: The "Check This Server" button with the green "Ready" label beside it and the detail box below showing the ready-to-pair message, with the amber port-forwarding notice directly underneath. A second variant showing the amber "Needs Attention" label with a failure message would also be useful. -->

### Pairing Two Servers

You will do this **twice** — once on each server. Start with whichever server is easier to reach.

**Opening WireShield**

From a backup task's parameters, click the **Connect Off-Site Server** button. This saves your in-progress task and opens WireShield.

When you arrive this way, a banner appears at the top of WireShield:

> Pick the off-site server you want to back up to, and we'll fill it in for you. **[Back to Task Scheduler]**

That banner is your way back. WireShield remembers the task you were editing, so nothing is lost.

> **Note:** The app's **Server Management → Network** tab can also start pairing via its **New Tunnel** button. That opens the app's own tunnel dialog rather than the WireShield view described here — see [VPN Tunnels](#vpn-tunnels).

Expand **Connect to an Off-Site Server** — *"Link this server to one at another location using a 6-character code."*

![Choosing a pairing mode](images/wireshield-choose-mode-708279b66a.png)
<!-- SCREENSHOT: The expanded "Connect to an Off-Site Server" panel showing the "Name this connection" field filled with "offsite-backup", the "Code expires after" dropdown, and the two mode buttons — "Start Here — Create a Code" and "I Already Have a Code" — with their descriptions. -->

**On the first server — create the code**

1. In **Name this connection**, type a name such as `offsite-backup`. Letters, numbers, and dashes, up to 15 characters.
2. Set **Code expires after** — 15 minutes, 30 minutes, 1 hour, or 2 hours.
3. Click **Start Here — Create a Code**. The button reads **Creating Code…** while it contacts the pairing service.
   > *"Do this on one of the two servers. You get a 6-character code to type into the other one."*
4. The **Your Connection Code** screen appears:
   > *"Go to the other server, open WireShield, choose "I Already Have a Code", and type this in."*

   It shows a large 6-character code — for example `ABC123`. Click **Copy Code** to copy it; the button changes to **Copied**.
5. A countdown appears: *"Waiting for the other server to connect — code expires in 3:45 (at 14:32)."*

Leave this screen open. **Cancel** abandons the code if you change your mind.

![Your Connection Code](images/wireshield-connection-code-f730ae0e8f.png)
<!-- SCREENSHOT: The "Your Connection Code" screen with the instruction line, the large 6-character code in monospace, the Copy Code button, the "Waiting for the other server to connect — code expires in M:SS (at HH:MM)" countdown line, and the Cancel button. -->

**On the second server — enter the code**

1. Open WireShield on the second server and expand **Connect to an Off-Site Server**.
2. Click **I Already Have a Code**.
   > *"Do this on the second server, using the code from the first one."*
3. Type the 6-character code into the large input field. It converts to uppercase automatically.
   > *"Type the 6-character code shown on the other server. The connection is named automatically to match it."*

   You do **not** need to type the connection name on this side — it is copied from the first server for you.
4. Click **Connect** (or press Enter). The button reads **Connecting…**.

![Entering the connection code](images/wireshield-enter-code-45b7f0de0a.png)
<!-- SCREENSHOT: The "Enter the Code" screen with its instruction line, the large centred uppercase input showing a partially typed code (placeholder is ABC123), the Connect button, and the ← Back link. -->

**Both servers**

A spinner appears with *"Setting up the secure connection…"*, then a green checkmark:

> **Connected** — "The two servers are now linked. This connection comes back automatically after a reboot."

Click **Done** to return.

![Tunnel connected](images/wireshield-connected-3db5b4b610.png)
<!-- SCREENSHOT: The success screen with the large green checkmark, the "Connected" heading, the "The two servers are now linked…" message and the Done button. A second capture of the "Setting up the secure connection…" spinner state would also be useful. -->

> **Note:** The tunnel is enabled at boot on both servers, so it survives reboots and power outages without any action from you.

> **Tip:** Each tunnel gets its own private `/24` subnet from the `10.45.0.0/16` range. The server that created the code takes the `.1` address and the server that joined takes `.2` — so a first tunnel is typically `10.45.0.1` and `10.45.0.2`.

### Managing Off-Site Connections

The **Off-Site Connections** section lists every tunnel. *"Select a row to see the server on the other end."*

Each row shows a status dot, the connection name, a health label, and a count such as *"1 server on the other end"*:

| Dot | Label | Meaning |
|---|---|---|
| Green | **Connected** | The tunnel is up and traffic is flowing |
| Amber | **Partially Connected** | Some peers are reachable, others are stale |
| Red | **Disconnected** | No recent handshake |
| Grey | **Empty** | The tunnel exists but nothing has joined it yet |

> **Note:** **Empty** is normal right after you create a code on the first server — the connection stays empty until the second server joins.

Click a row to expand it. The first line is **This server** with this end's tunnel address (such as `10.45.0.1`). Below it is each server on the other end, showing its name, its tunnel IP, and traffic counters — *"Received 1.4 MB · Sent 801.0 KB"*. If nothing has joined yet you will see *"Nothing connected on the other end yet."*

> **Note:** Remote servers are usually listed under an automatically generated name like `peer-4PaQvxUb`, derived from that server's public key. If the server reported a hostname during pairing, that is shown instead. A server with no name at all appears as **Other server**.

![Expanded off-site connection](images/wireshield-connections-list-5aa451a752.png)
<!-- SCREENSHOT: The Off-Site Connections list with one row expanded, showing the green dot and "Connected" label, the "N servers on the other end" count, the "This server" line with its 10.45.0.1 address, and a peer row with its auto-generated peer-XXXXXXXX name, tunnel IP and "Received … · Sent …" counters. -->

**Refresh** re-checks status; it reads **Refreshing…** while it works. When there are no tunnels at all: *"No off-site connections yet — Use 'Connect to an Off-Site Server' above to link another server."*

**Manage** opens a modal titled *"Manage `<connection name>`"*:

| Control | What it does |
|---|---|
| **Status** | The same health label as the list row, or **Unknown** |
| **Servers on the other end** | How many peers have joined |
| **Remove** (per server) | Removes that server from the connection |
| **Reconnect** | Restarts the tunnel — the first thing to try if a connection goes amber or red. Reads **Working…** while it runs. |
| **Remove Connection** | Deletes the tunnel entirely |

![Manage connection modal](images/wireshield-manage-modal-b249db2f81.png)
<!-- SCREENSHOT: The "Manage offsite-backup" modal showing the Status and "Servers on the other end" count at the top, the "Servers on the other end" list with one peer, its tunnel IP and its red Remove button, and the Reconnect and Remove Connection buttons in the footer. -->

### Using the Tunnel in a Backup Task

If you opened WireShield from a backup task, you do not need to copy any addresses by hand. While the *"Pick the off-site server you want to back up to"* banner is showing:

- Click **Use This Connection** on a connection row, or
- Expand the row and click the server you want — each peer row becomes clickable and shows a **Use →** hint.

Either way, WireShield hands the tunnel IP back to the Task Scheduler and returns you to the Backup Manager, where your in-progress task is restored with the remote host already filled in. Set your schedule and save.

If you opened WireShield some other way, expand the connection, note the remote server's **tunnel IP** (for example `10.45.0.2`), and type it into the task's remote host field yourself. The destination is then treated exactly like a server on your own LAN.

From that point on, every run of the task travels through the encrypted tunnel. Nothing else about the task changes.

![Tunnel IP used in a backup task](images/wireshield-tunnel-ip-in-task-9170c3b61d.png)
<!-- SCREENSHOT: Two-part capture — first the WireShield list in select mode showing the "Use This Connection" button and an expanded peer row with the "Use →" hint, then the remote backup task Parameters panel with the remote host field auto-filled with the tunnel IP. -->

> **Tip:** Every tunnel also appears on the Dashboard's **Topology Map**, which is the quickest way to confirm at a glance that your off-site link is live.

---

## 15. Restoring Data

### Restoring from a Local Backup

On the **Local Backups** tab, select a task and click **View/Restore**. Click a folder name to expand or collapse it. Tick individual files or a whole folder, then choose **Restore Selected** to return those files to their original locations.

**Delete** removes the entire server backup after confirmation, including unchecked files. It leaves the scheduled task and local files intact.

![Delete Backup confirmation for the entire server backup](images/local-backup-delete-confirm-a91f6c2053.png)

![Browsing a local backup](images/restore-local-browser-aa6c816073.png)
<!-- SCREENSHOT: View/Restore with an expanded folder, several files checked, and Restore Selected and Delete visible. -->

### Restoring from a Remote Backup

On the **Remote Backups** tab, connect to your server and click **Restore** in the view switcher at the top right. The switcher has three segments — **Backups**, **Restore**, and **Snapshots** — so click **Backups** whenever you want to go back to the task list.

**Choose a source**

| Source | Then pick |
|---|---|
| **Server Backups** | A backup task from the dropdown. Each entry shows its direction — `→ host:path` for pushes, `← host:path` for pulls. |
| **Cloud Backups** | A cloud account from the dropdown |

**Browse the files**

The left panel lists files and folders. Click a folder to open it, use the `..` row to go up, and use the breadcrumb trail at the top to jump back several levels. Click the **Name** header to change sort order.

**Select All** and **Deselect All** work on the current folder, and a badge shows how many items you have selected.

If nothing appears you will see a prompt such as *"Select a backup task to browse remote files."* or *"No files found at this location."*

![Remote restore — browsing backed-up files](images/restore-remote-browser-736f4fdd30.png)
<!-- SCREENSHOT: The Restore view showing the source dropdown (Server Backups / Cloud Backups), the backup task picker with a "→ host:path" entry, the breadcrumb trail, and the file list with the `..` row, several items ticked, the Select All / Deselect All buttons and the selected-count badge. -->

**Choose where to restore**

The right panel is **Restore Destination**:

| Option | Details |
|---|---|
| **Restore to Server** | Defaults to mounted ZFS data storage. Choose a discovered **Server destination path** or enter an absolute path within a mounted ZFS dataset. Tick **Restore to original path** to use the location they came from. To use a non-ZFS location, explicitly tick **Allow a custom path outside ZFS storage** and heed the boot-drive warning. Optionally tick **Create folder if it doesn't exist** and **Create as ZFS dataset** (which asks for a **Parent dataset**, for example `tank/data`). |
| **Download to this Computer** | Saves the files locally. Click **Browse** to choose a **Download to** folder. |

![Restore Destination panel](images/restore-destination-panel-11ee2b2889.png)

Server-side restores (cloud, server-to-server, and snapshot) and folder creation require mounted, writable ZFS data storage by default. Symlinks are resolved before checking the actual filesystem; a configured but unmounted dataset directory is not sufficient. The **Allow a custom path outside ZFS storage** option permits an explicitly selected final destination on another filesystem, including original-location restores. Such a destination can fill the server's boot drive and make the server unusable; check its backing filesystem and free space first. Paths must still be absolute and writable.

Automatic server-side staging and restore dataset creation remain ZFS-only regardless of the custom-path option. Staging never falls back to `/tmp` or the OS disk. If storage discovery or validation fails, mount the ZFS dataset, check permissions, and retry, or deliberately enable the custom-path option for a final destination only. Existing restore data is not moved or deleted by these checks.

Downloads to this computer may use any local folder; only their server-side staging (including a Windows SMB share's staging directory) must be on ZFS.
<!-- SCREENSHOT: The Restore Destination panel with "Restore to Server" selected, the "Restore to original path" checkbox unticked so the Server destination path field is visible, and the "Create folder if it doesn't exist" and "Create as ZFS dataset" options shown with the Parent dataset field. -->

Start the restore. Progress is shown as *"Restoring…"* and then *"Restore Complete"*. A **Cancel** button is available while it runs; a cancelled restore is reported as cancelled rather than complete, and any failure is reported with the error.

![Restore in progress](images/restore-progress-82eefeeefe.png)
<!-- SCREENSHOT: The restore progress state showing the "Restoring…" label, a progress bar and the Cancel button. A second capture of the "Restore Complete" success state would also be useful. -->

### Snapshots

On the **Remote Backups** tab, click **Snapshots** to open the snapshot manager. This is where ZFS point-in-time copies live — including the hourly, daily, and weekly snapshots that Super Simple Setup schedules for you on every new server.

The left panel lists your **Datasets**. Select one to see its snapshots. A **New Snapshot** button at the top lets you take one on demand — useful right before a risky change — without waiting for the schedule. Each snapshot offers three actions:

| Action | What it does |
|---|---|
| **Browse files** | Opens the snapshot's contents so you can pull individual files out of it |
| **Rollback** | Reverts the entire dataset to that point in time |
| **Delete** | Removes the snapshot |

Snapshots that serve as replication anchors are marked, and hovering over the marker shows which tasks depend on them.

![Snapshot manager](images/snapshots-manager-8263c40e9e.png)
<!-- SCREENSHOT: The snapshot manager with the Datasets list on the left, one dataset selected, the New Snapshot button in the header, and its snapshots listed on the right with timestamps and the Browse files / Rollback / Delete icons. Include at least one snapshot showing the replication-anchor marker. -->

![Snapshot file selection with a restore destination and custom path option](images/snapshot-restore-destination-20b67b0dd8.png)

> **Warning:** **Rollback** discards every change made after the snapshot was taken. If you only need a few files, use **Browse files** instead.

> **Note:** Snapshots that anchor a replication task should not be deleted — removing them forces the next replication to send everything from scratch.

---

## 16. Automatic Updates

The Storage Wizard checks for a new release shortly after startup, and when one is found a notification appears in the app. Nothing is downloaded or installed until you say so — the app will not download in the background on its own, and it will not install an update when you quit. Pre-release versions are never offered.

![Update notification](images/update-notification-f1e9f5d3f9.png)
<!-- SCREENSHOT: The Update Available notification showing the version line, the release notes panel, and the Dismiss / Download Update buttons. -->

The notification walks through four states:

| State | What you see |
|---|---|
| **Update Available** | *"Version X is available. You are on Y."* with the release notes, plus **Dismiss** and **Download Update** |
| **Downloading Update** | A progress bar and percentage, plus **Continue in Background** |
| **Update Ready to Install** | *"Version X has been downloaded and is ready to install."* with **Later** and the install button |
| **Update Failed** | The reported reason, so you can retry from Settings |

The install button is **Install Now** on Linux and **Restart & Install** on Windows and macOS, and each platform gets a short note explaining what happens next:

- **Linux** — *"Your computer will ask for your password."* Installing replaces the system package, which needs administrator access. This is the password for **this computer**, not for a server.
- **Windows** — *"The app will close and reopen."* The installer runs in the background and Windows may briefly show a security prompt.
- **macOS** — *"The app will close and reopen."* If you launched the app from its disk image, move it to Applications first.

You can also drive all of this by hand from **Settings → System → Updates**, which shows the current version and offers **Check for Updates**, **Download Update**, the install button, and **Show Details** to reopen the notification.

Updates are disabled while running a development build. Pre-release versions are never installed automatically.

To update the **server** components (Houston Broadcaster, Super Simple Setup, Task Scheduler, WireShield), re-run the Setup Wizard connection step or the **Add Existing Backup Server** flow — both check the installed versions against the minimums this app needs and upgrade anything that is missing or out of date, without touching your pools, datasets, or shares.

---

## 17. Viewing Logs

Open **View Logs** from the menu, or **Logs** from Quick Actions. A **Log Viewer** window opens over whatever you were doing — *"View logs from the local client app and connected servers."* — so you never lose your place.

Passwords, tokens, and other secrets are automatically redacted before anything is written to disk.

![Log viewer](images/log-viewer-3190f03ae6.png)
<!-- SCREENSHOT: The Log Viewer modal on the Client Logs tab, showing the "Log Viewer" heading and subtitle, the Refresh and Close (✕) icons in the header, the Client Logs / Server Logs tab bar, and a mix of info, warning and error entries with timestamps. -->

The viewer has two tabs, plus a third that only appears when you opened it from a specific backup task:

| Tab | What it shows |
|---|---|
| **Task Log** | The run history for the backup task you opened it from. If you opened it for several tasks at once, a dropdown lets you switch between them. This tab is hidden unless you arrived here from a task. |
| **Client Logs** | This desktop app's own activity — discovery, SSH connections, backup scheduling, restores, and errors. A **Log Date** dropdown picks which day's file to read, with today's marked *(today)*. |
| **Server Logs** | Log files pulled from a connected server |

On the **Server Logs** tab, a connection bar appears above the output:

| Control | What to do |
|---|---|
| **Server** | Pick which server to pull logs from |
| **Source** | Choose *All server logs*, *setup-module.log*, or *easysetup-\*.log* |
| **Fetch Server Logs** | Retrieves the logs. Reads **Fetching…** while it works. |

Server Logs reuses your current sign-in. If the server requires authentication, Storage Wizard tries the administrator password saved for that server in the encrypted vault, then any login available in the current session. If neither works, enter an administrator username and password in **Server Login Required**. A saved SMB password or SSH key alone does not sign you in to Server Logs.

![Administrator sign-in prompt for server logs](images/log-viewer-server-auth-dd72f05235.png)

![Server logs tab](images/log-viewer-server-7d4fd60717.png)
<!-- SCREENSHOT: The Log Viewer on the Server Logs tab, showing the Server dropdown, the Source dropdown expanded with its three options, and the Fetch Server Logs button. -->

The **Refresh** icon in the header re-reads the current view, and the **✕** closes the viewer and returns you to what you were doing.

For a specific backup task:

- **Local Backups:** select the task and click **Logs**
- **Remote Backups:** select the task and click **Logs**

Log retention is controlled in **Settings → System → Advanced → Log retention**.

---

## 18. Frequently Asked Questions

**What is the difference between Local Backups and Remote Backups?**
Local Backups copy folders from *this computer* to a share on your server, and the schedule lives on this computer. Remote Backups run *on the server* and copy server data to another server or to the cloud — they keep running whether or not your computer is on.

**Do I need to leave my computer on for backups to run?**
For **Local Backups**, yes — both this computer and the server must be powered on at the scheduled time. For **Remote Backups**, no; the server handles everything itself.

**My server does not appear in the discovery dropdown.**
Wait a minute after powering on and click **Rescan Servers**. If it still does not appear, enter the IP address in **Connect manually via IP**, and turn on **Fallback network scan** in Settings → Network → Connection. Automatic discovery uses mDNS, which some networks block.

**Should I choose Simple or Custom setup?**
Choose **Simple**. It applies 45Drives' best practices based on the drives you installed and produces a fully production-ready server. Use **Custom** only when you need a specific RAID level, extra datasets, multiple shares, or additional user accounts.

**What protection do I get out of the box?**
Simple setup builds one storage pool with the best redundancy your drive count allows — RAID-Z2 at 5 or more drives, RAID-Z1 at 3 or 4, a mirror at 2 — holds any leftover drive as a hot spare, and schedules hourly, daily, and weekly ZFS snapshots plus a weekly scrub. That covers drive failure and accidental deletion.

**Is that the same as an off-site backup?**
No. Redundancy and snapshots both live in the same chassis, so they do nothing about fire, theft, or flood. For that you need a copy somewhere else — a **Remote Backup** task over a **WireShield** tunnel, or a **Cloud Backup**.

**Should I tick "Disable Root SSH" during setup?**
Only if you are sure. It is off by default because the Storage Wizard, Bulk Setup, and 45Drives support all reach the server over SSH, and several of those flows expect to sign in as root. Your admin user can still use `sudo` either way.

**Why does the app keep asking for my admin password in Server Management?**
Anything that removes or overwrites existing configuration — destroying a dataset, deleting a user, changing a share — re-checks your admin password against the server before it runs. After the first confirmation it stays unlocked for five minutes, shown by the amber **Admin unlocked** badge in the header.

**What is a "Backup only" server?**
One added with **Connect for Backup Only**, using just the Samba share details. Backups run normally, but because no administrator password is stored on this computer the app cannot read its storage or manage its users and shares. Add the admin credentials from Server Management to promote it.

**Which backup type should I use for a second server?**
If both servers run ZFS, use **ZFS Backup (Server-to-Server)** — it sends only incremental changes and preserves permissions and metadata exactly. Otherwise use **File Copy / Sync (Rsync)**.

**Do I have to open ports for WireShield?**
Only one side needs to be reachable. Each tunnel uses its own UDP port, assigned from 51820 upward, and WireShield tries to open it automatically via UPnP. Click **Check This Server** to see the exact port it will use. If UPnP fails and both servers are behind NAT, forward that port on one of them. Servers on the same local network usually pair without any port forwarding.

**Does my backup data pass through 45Drives' servers?**
No. The coordination service only helps the two servers find each other and exchange keys during pairing. All backup traffic flows directly between your servers through the encrypted tunnel.

**Does the tunnel survive a reboot?**
Yes. WireShield enables the tunnel at boot on both servers.

**Where are my passwords stored?**
Server logins are stored securely on your own computer and never leave it. You can review, filter, and clean them up from **Manage Connections**.

**I forgot my server password. Can I recover it?**
No. The setup wizard warns you to record your Server Name, Network Folder Name, Username, and Password because they cannot be retrieved afterwards. You would need physical or console access to the server to reset the account.

**Can I stop a backup that is already running?**
Yes. Select the task in the Local Backups list and click **Stop Run**, or use the stop icon in the task's own row. Whatever has already been copied stays put and the next run picks up where it left off. The task is recorded as **Cancelled**, not failed.

**Can I set up several servers at once?**
Yes — use **Setup Multiple Servers** for Bulk Server Setup, and export a template so you can reuse the same configuration next time.

**Does the app update itself?**
It checks for updates shortly after launch and tells you when one is available, but it never downloads or installs anything without your say-so. You click **Download Update**, then **Install Now** (Linux) or **Restart & Install** (Windows and macOS). Nothing is installed when you quit the app.

**Do I need a different macOS download for my Mac?**
No. There is a single universal macOS build that runs natively on both Apple Silicon and Intel. The older `arm64` and `x64` downloads no longer exist. Choose the `.pkg` if you plan to use Local Backups — it installs the background backup service during installation, so the app never has to ask you for an administrator password later.

**Why does macOS say "Protocase Incorporated" added a background item?**
That is expected. Protocase is 45Drives' parent company and the identity the app is code-signed with, so macOS shows that name rather than 45Drives. The background item it refers to is the backup service that runs your scheduled Local Backups.

**I clicked Allow on the macOS permission prompt, but Full Disk Access is still switched off. Did it fail?**
No — they are two different permissions. The prompt that asks to *"access files on a network volume"* grants the app access to the backup share and is recorded under Privacy & Security → Files and Folders. Full Disk Access is a separate permission belonging to the background service, and macOS has no way to prompt for it at all. If you back up a protected folder, you must switch **StorageWizardBackup** on yourself in System Settings → Privacy & Security → Full Disk Access. The wizard tells you on the Congratulations step when this is needed.

---

## 19. Troubleshooting

| Symptom | What to check |
|---|---|
| **Server not discovered** | Confirm the Ethernet cable goes to a router or switch, not directly to your computer. Click **Rescan Servers**. Enter the IP manually. Enable **Fallback network scan** in Settings. |
| **Setup Wizard says installation failed** | Expand the **Troubleshooting steps** section on that screen. Verify the username has root or sudo rights, and that the password is correct. |
| **Setup finished but the server is unreachable** | If you changed the Server Name, the server reboots to finalise the hostname change. Wait a minute and reconnect using the new name or the IP. |
| **Drives missing from the drive view** | Power the server down, reseat the drives, and power back on. The drive view refreshes every few seconds, so missing drives will reappear on their own once seated. |
| **"Cannot proceed with errors" on the drive step** | Read the **Issues** panel. Common causes are mismatched drive capacities and drives reporting health warnings. |
| **Super Simple Setup says "Setup failed."** | Click **View Logs** on that screen to see which step stopped and why, then **Restart Services and Retry**. |
| **Setup finished but shows warnings** | Expand the **⚠ N warnings** section and click **View Logs**. The server is usable, but read them before relying on it. |
| **Server Management keeps asking for the admin password** | That is expected for destructive changes. Confirm once and it stays unlocked for five minutes — the amber **Admin unlocked** badge in the header shows how long is left. |
| **A server shows "Backup only" and its storage is blank** | It was added with **Connect for Backup Only**, so no admin credential is stored here. Backups still run. Open Server Management and click **Add Admin Credentials** to manage it. |
| **Local backup fails with invalid credentials** | Re-check the Samba username and password. These are the User Name and Password you created during Super Simple Setup, not your computer's login. |
| **Backup source does not exist** | The backup failed because the source folder was moved, renamed or deleted. Restore the folder or edit the task to select the correct source, then run it again. |
| **rsync exit 23** | The transfer was incomplete. Check the task log for missing paths or permission errors, correct them and rerun the backup. |
| **Local backups never run on macOS** | Local Backups run from a background service, not cron. Open **System Settings → Privacy & Security → Full Disk Access** and check that **StorageWizardBackup** is present *and its toggle is on* — it lists itself with the toggle off, and macOS never prompts you to turn it on. If it is missing, open the backup's Summary screen and click **Open Full Disk Access settings**, then add `/Library/Application Support/45Drives/Houston/bin/StorageWizardBackup`. If you installed from the `.dmg`, also confirm you entered your administrator password when the first backup asked for it. |
| **Local backups never run on Linux** | Linux schedules Local Backups with cron, and the first one needs your admin password to set up the server connection. Re-run the wizard and supply it when prompted. |
| **Remote backup task fails** | Select the task and click **Logs**. Check that the destination path exists and that the remote user has write permission. |
| **Cloud sign-in window never opens** | Allow pop-ups for the app and click **Authenticate with `<Provider>`** again. |
| **WireShield says "Needs Attention"** | Read the reported reason. Most often the server cannot reach the pairing coordinator — check the server's internet access and DNS. |
| **Pairing code expired** | Codes expire after the timeout you chose. Click **Cancel** and create a new code. |
| **Tunnel shows amber or red** | Open **Manage** on that connection and click **Reconnect**. If it stays down, run **Check This Server** to find the tunnel's UDP port and confirm it is forwarded on at least one side. |
| **Backup over the tunnel is slow** | Confirm the task targets the tunnel IP (for example `10.45.0.2`) and not a public address, and check the traffic counters in the expanded connection view to confirm data is moving. |
| **Backup list feels sluggish** | In Remote Backup Settings, set **Status Refresh** to **Slow** to reduce load on the server. |
| **Something looks wrong in the UI** | Open **Settings → Client → Display** and click **Reset guided tours** to replay the walkthroughs, or check **View Logs** for errors. |

---

*45Drives Storage Wizard — © 45Drives. For support, contact your 45Drives representative or visit [45drives.com](https://www.45drives.com).*
