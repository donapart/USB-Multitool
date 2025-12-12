/**
 * USB Multitool - VS Code Extension
 * Power-User Control Panel for USB Operations
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

// Core imports
import {
    StructuredLogger,
    JobManager,
    EnhancedSafetyGuard,
    ConfirmationManager,
    PlanBuilder,
    ElevationChecker,
    OperationExecutor,
    FlashOperation,
    BackupOperation
} from './core';

// Providers
import { DeviceProvider, DiskQuickPickItem } from './providers/devices';
import { ProfileProvider } from './providers/profiles';
import { HistoryProvider } from './providers/history';
import { ProfileTemplateManager } from './providers/profile-templates';

// Engines & Utilities
import { QemuEngine } from './engines/qemu';
import { VentoyEngine } from './engines/ventoy/ventoy';
import { IsoDownloader } from './net/downloader';
import { IsoCatalogUpdater } from './net/catalog-updater';
import { HealthCheckEngine } from './engines/health-check';
import { RemoteDetector } from './utils/remote-detector';
import { CloudInitGenerator } from './generators/cloud-init';
import { AutounattendGenerator } from './generators/autounattend';
import { ProxmoxAnswerFileGenerator } from './generators/proxmox-answer';
import { DiskInfo } from './utils/system';

// Webview
import { EnhancedFlashWizardPanel } from './webview/enhanced-flash-wizard';

export function activate(context: vscode.ExtensionContext) {
    const rootPath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

    // ==================== CORE INITIALIZATION ====================
    
    // Structured Logger with Output Channel
    const logger = new StructuredLogger(rootPath, 'USB Multitool');
    logger.info('System', '🔌 USB Multitool Activated', {
        metadata: { version: '2.1.0', platform: process.platform }
    });

    // Job Manager
    const jobManager = new JobManager(logger);

    // Safety Components
    const elevationChecker = new ElevationChecker(logger);
    const safetyGuard = new EnhancedSafetyGuard(logger);
    const planBuilder = new PlanBuilder(elevationChecker);
    const confirmationManager = new ConfirmationManager(safetyGuard, logger);

    // Operation Executor
    const operationExecutor = new OperationExecutor(
        jobManager,
        logger,
        safetyGuard,
        confirmationManager,
        planBuilder,
        elevationChecker
    );

    // Register operation handlers
    const scriptsPath = path.join(context.extensionPath, 'scripts');
    operationExecutor.registerHandler('flash', new FlashOperation(elevationChecker, scriptsPath));
    operationExecutor.registerHandler('backup', new BackupOperation(elevationChecker));
    operationExecutor.registerHandler('restore', new FlashOperation(elevationChecker, scriptsPath)); // Reuse flash

    // ==================== PROVIDERS ====================

    const deviceProvider = new DeviceProvider();
    const profileProvider = new ProfileProvider(rootPath);
    const historyProvider = new HistoryProvider(logger);
    const templateManager = new ProfileTemplateManager(context.extensionPath);

    // Register Tree Views
    vscode.window.registerTreeDataProvider('usb-multitool.devices', deviceProvider);
    vscode.window.registerTreeDataProvider('usb-multitool.profiles', profileProvider);
    vscode.window.registerTreeDataProvider('usb-multitool.history', historyProvider);

    // ==================== OTHER ENGINES ====================

    const qemuEngine = new QemuEngine();
    const ventoyEngine = new VentoyEngine();
    const downloader = new IsoDownloader();
    const catalogUpdater = new IsoCatalogUpdater();
    const healthCheckEngine = new HealthCheckEngine(elevationChecker);
    
    // Detect remote workspace
    const remoteInfo = RemoteDetector.detect();
    if (remoteInfo.isRemote) {
        logger.info('System', `Remote workspace detected: ${RemoteDetector.getDescription(remoteInfo)}`, {
            metadata: {
                isRemote: remoteInfo.isRemote,
                type: remoteInfo.type,
                host: remoteInfo.host,
                user: remoteInfo.user
            }
        });
    }
    const cloudInitGen = new CloudInitGenerator();
    const autounattendGen = new AutounattendGenerator();
    const proxmoxGen = new ProxmoxAnswerFileGenerator();

    // ==================== JOB EVENT HANDLERS ====================

    jobManager.onJobEvent(event => {
        switch (event.type) {
            case 'started':
                logger.info('Job', `Job started: ${event.job.type}`, { jobId: event.job.id });
                break;
            case 'completed':
                vscode.window.showInformationMessage(
                    `✅ ${event.job.type} completed successfully!`
                );
                break;
            case 'failed':
                vscode.window.showErrorMessage(
                    `❌ ${event.job.type} failed: ${event.job.error?.message}`
                );
                break;
            case 'canceled':
                vscode.window.showWarningMessage(`⚠️ ${event.job.type} was canceled`);
                break;
        }
        // Refresh history
        historyProvider.refresh();
    });

    // ==================== COMMANDS ====================

    // SCAN DEVICES
    const disposableScan = vscode.commands.registerCommand('usb-multitool.scanDevices', async () => {
        vscode.window.showInformationMessage('🔍 Scanning for USB Devices...');
        logger.info('Scan', 'Started device scan');
        await deviceProvider.refresh();
        logger.info('Scan', 'Device scan completed');
    });

    // FLASH IMAGE (Enhanced with Safety Flow)
    const disposableFlash = vscode.commands.registerCommand('usb-multitool.flashImage', async () => {
        logger.info('Flash', 'Initiated Flash command');

        // 1. Select Device
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
            deviceProvider.getDeviceQuickPicks(),
            { placeHolder: 'Select target USB device' }
        );

        if (!device) {
            logger.info('Flash', 'Cancelled - no device selected');
            return;
        }

        // 2. Safety Check (Quick)
        const safetyResult = safetyGuard.check(device.disk, 'flash');
        if (safetyResult.blocked) {
            vscode.window.showErrorMessage(`🛑 BLOCKED: ${safetyResult.reason}`);
            logger.warn('Safety', `Flash blocked: ${safetyResult.reason}`, {
                deviceId: device.disk.id
            });
            return;
        }

        // Show warnings
        if (safetyResult.warnings.length > 0) {
            const proceed = await vscode.window.showWarningMessage(
                `⚠️ Warnings:\n${safetyResult.warnings.join('\n')}\n\nProceed anyway?`,
                'Proceed', 'Cancel'
            );
            if (proceed !== 'Proceed') return;
        }

        // 3. Select Image
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select ISO/Image',
            filters: { 'Images': ['iso', 'img', 'bin', 'raw'] }
        });

        if (!uri?.[0]) {
            logger.info('Flash', 'Cancelled - no image selected');
            return;
        }
        const imagePath = uri[0].fsPath;

        // 4. Options
        const config = vscode.workspace.getConfiguration('usbMultitool');
        const optionsPicked = await vscode.window.showQuickPick([
            { label: '$(flame) Flash Now', description: 'Write image to device', value: 'flash' },
            { label: '$(flame) Flash + Verify', description: 'Write and verify afterwards', value: 'flash-verify' },
            { label: '$(eye) Dry Run', description: 'Show what would happen (no write)', value: 'dry-run' }
        ], { placeHolder: 'Select Flash Mode' });

        if (!optionsPicked) return;

        const dryRun = optionsPicked.value === 'dry-run';
        const verify = optionsPicked.value === 'flash-verify' || config.get('verifyAfterFlash', false);
        const eject = config.get('ejectAfterFlash', true);

        // 5. Execute via Operation Executor
        try {
            await operationExecutor.execute('flash', device.disk, {
                imagePath,
                verify,
                dryRun,
                ejectAfter: eject
            });
        } catch (e: any) {
            if (e.message !== 'Operation canceled by user') {
                vscode.window.showErrorMessage(`Flash error: ${e.message}`);
            }
        }
    });

    // FLASH WIZARD (Enhanced Webview)
    const disposableFlashWizard = vscode.commands.registerCommand('usb-multitool.flashWizard', async () => {
        logger.info('Wizard', 'Opening Enhanced Flash Wizard');

        // Get devices
        let devices: DiskInfo[] = [];
        if (process.platform === 'win32') {
            const { WindowsDiscovery } = await import('./discovery/windows');
            devices = await new WindowsDiscovery().scan();
        } else if (process.platform === 'linux') {
            const { LinuxDiscovery } = await import('./discovery/linux');
            devices = await new LinuxDiscovery().scan();
        } else if (process.platform === 'darwin') {
            const { MacOSDiscovery } = await import('./discovery/macos');
            devices = await new MacOSDiscovery().scan();
        }

        const wizardPanel = EnhancedFlashWizardPanel.createOrShow(
            context.extensionUri,
            devices,
            {
                onFlash: async (device, imagePath, options) => {
                    const job = await operationExecutor.execute('flash', device, {
                        imagePath,
                        verify: options.verify,
                        dryRun: options.dryRun,
                        ejectAfter: options.eject,
                        label: options.label
                    });
                    return job.id;
                },
                onCancel: async (jobId) => {
                    operationExecutor.cancel(jobId);
                },
                onRefreshDevices: async () => {
                    if (process.platform === 'win32') {
                        const { WindowsDiscovery } = await import('./discovery/windows');
                        return await new WindowsDiscovery().scan();
                    } else if (process.platform === 'linux') {
                        const { LinuxDiscovery } = await import('./discovery/linux');
                        return await new LinuxDiscovery().scan();
                    } else if (process.platform === 'darwin') {
                        const { MacOSDiscovery } = await import('./discovery/macos');
                        return await new MacOSDiscovery().scan();
                    }
                    return [];
                }
            },
            safetyGuard,
            planBuilder
        );

        // Connect job events to wizard
        const jobEventDisposable = jobManager.onJobEvent(event => {
            if (event.type === 'progress') {
                wizardPanel.updateProgress(event.job.progress);
            } else if (event.type === 'completed') {
                wizardPanel.completeOperation(true, 'Flash completed successfully!');
            } else if (event.type === 'failed') {
                wizardPanel.completeOperation(false, event.job.error?.message || 'Operation failed');
            }
        });

        context.subscriptions.push(jobEventDisposable);
    });

    // TEST BOOT (QEMU)
    const disposableTestBoot = vscode.commands.registerCommand('usb-multitool.testBoot', async (item?: any) => {
        let deviceId: string | undefined;

        if (item?.deviceId) {
            deviceId = item.deviceId;
        } else {
            const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
                deviceProvider.getDeviceQuickPicks(),
                { placeHolder: 'Select USB device to Test Boot' }
            );
            deviceId = device?.disk.id;
        }

        if (deviceId) {
            logger.info('QEMU', `Test boot on ${deviceId}`);
            try {
                await qemuEngine.launch(deviceId);
                logger.info('QEMU', `Launched QEMU for ${deviceId}`);
            } catch (e: any) {
                vscode.window.showErrorMessage(`QEMU Start Failed: ${e.message}`);
                logger.error('QEMU', `Failed: ${e.message}`);
            }
        }
    });

    // INSTALL VENTOY (with Enhanced Safety)
    const disposableInstallVentoy = vscode.commands.registerCommand('usb-multitool.installVentoy', async (item?: any) => {
        const device = item?.deviceId 
            ? item 
            : await vscode.window.showQuickPick<DiskQuickPickItem>(
                deviceProvider.getDeviceQuickPicks(),
                { placeHolder: 'Select Device for Ventoy' }
            );

        if (!device) return;

        const disk: DiskInfo = device.disk || device;
        const deviceId = disk.id || device.deviceId;

        // Safety check
        const safetyResult = safetyGuard.check(disk, 'ventoy-init');
        if (safetyResult.blocked) {
            vscode.window.showErrorMessage(`🛑 BLOCKED: ${safetyResult.reason}`);
            return;
        }

        // Build plan
        const plan = planBuilder.buildPlan('ventoy-init', disk, {});

        // Request confirmation
        const confirmation = await confirmationManager.requestConfirmation(
            disk, 'ventoy-init', plan
        );

        if (confirmation.confirmed) {
            try {
                await ventoyEngine.install(deviceId);
                logger.info('Ventoy', `Installed on ${deviceId}`);
                vscode.window.showInformationMessage('✅ Ventoy installed successfully!');
            } catch (e: any) {
                vscode.window.showErrorMessage(`Ventoy Install Failed: ${e.message}`);
                logger.error('Ventoy', `Install failed: ${e.message}`);
            }
        }
    });

    // BACKUP DEVICE
    const disposableBackup = vscode.commands.registerCommand('usb-multitool.backupDevice', async () => {
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
            deviceProvider.getDeviceQuickPicks(),
            { placeHolder: 'Select USB device to backup' }
        );

        if (!device) return;

        const saveUri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(path.join(rootPath || '', 'usb-backup.img')),
            filters: { 'Disk Image': ['img', 'bin'] }
        });

        if (!saveUri) return;

        try {
            await operationExecutor.execute('backup', device.disk, {
                outputPath: saveUri.fsPath
            });
        } catch (e: any) {
            if (e.message !== 'Operation canceled by user') {
                vscode.window.showErrorMessage(`Backup error: ${e.message}`);
            }
        }
    });

    // RESTORE DEVICE
    const disposableRestore = vscode.commands.registerCommand('usb-multitool.restoreDevice', async () => {
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select Backup Image',
            filters: { 'Disk Image': ['img', 'bin', 'iso'] }
        });

        if (!uri?.[0]) return;

        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
            deviceProvider.getDeviceQuickPicks(),
            { placeHolder: 'Select target USB device to restore to' }
        );

        if (!device) return;

        try {
            await operationExecutor.execute('restore', device.disk, {
                imagePath: uri[0].fsPath
            });
        } catch (e: any) {
            if (e.message !== 'Operation canceled by user') {
                vscode.window.showErrorMessage(`Restore error: ${e.message}`);
            }
        }
    });

    // COPY ISO TO VENTOY
    const disposableCopyVentoy = vscode.commands.registerCommand('usb-multitool.copyToVentoy', async () => {
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
            deviceProvider.getDeviceQuickPicks(),
            { placeHolder: 'Select Ventoy Stick (Destination)' }
        );

        if (!device) return;

        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select ISO to add',
            filters: { 'Images': ['iso', 'img'] }
        });

        if (!uri?.[0]) return;

        const mountPoint = device.disk.mountpoint;
        if (!mountPoint || mountPoint === 'No Mount') {
            vscode.window.showErrorMessage('Device must be mounted to copy ISOs. Please mount it first.');
            return;
        }

        try {
            logger.info('Ventoy', `Copying ${uri[0].fsPath} to ${mountPoint}`);
            await ventoyEngine.copyIso(uri[0].fsPath, mountPoint);
            vscode.window.showInformationMessage('✅ ISO Copied Successfully!');
            logger.info('Ventoy', 'Copy complete');
        } catch (e: any) {
            vscode.window.showErrorMessage(`Copy Failed: ${e.message}`);
            logger.error('Ventoy', `Copy failed: ${e.message}`);
        }
    });

    // DOWNLOAD ISO
    const disposableDownloadIso = vscode.commands.registerCommand('usb-multitool.downloadIso', async () => {
        const catalogPath = path.join(context.extensionPath, 'src', 'data', 'iso-catalog.json');
        let catalog: any[] = [];

        try {
            if (fs.existsSync(catalogPath)) {
                catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
            }
        } catch (e) {
            logger.error('Download', 'Failed to load catalog');
        }

        const picked = await vscode.window.showQuickPick(
            catalog.map(c => ({
                label: c.name,
                description: c.category,
                detail: c.url,
                iso: c
            })),
            { placeHolder: 'Select ISO to Download' }
        );

        if (picked) {
            const config = vscode.workspace.getConfiguration('usbMultitool');
            const defaultDir = config.get<string>('downloadDirectory') || rootPath || '';

            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(defaultDir, `${picked.iso.name}.iso`)),
                filters: { 'ISO': ['iso'] }
            });

            if (saveUri) {
                try {
                    logger.info('Download', `Downloading ${picked.iso.name}`);
                    await downloader.download(
                        picked.iso.url,
                        saveUri.fsPath,
                        picked.iso.checksum,
                        picked.iso.checksumType
                    );
                    vscode.window.showInformationMessage(`✅ Download Complete: ${picked.iso.name}`);
                    logger.info('Download', `Finished ${picked.iso.name}`);
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Download Failed: ${e.message}`);
                    logger.error('Download', `Failed: ${e.message}`);
                }
            }
        }
    });

    // GENERATE CONFIG
    const disposableGenerateConfig = vscode.commands.registerCommand('usb-multitool.generateConfig', async () => {
        const type = await vscode.window.showQuickPick([
            'Cloud-Init (user-data)',
            'Windows Autounattend.xml',
            'Proxmox Answer File (answer.toml)'
        ], { placeHolder: 'Select Config Type' });

        const generators: Record<string, { gen: any; ext: string; filename: string }> = {
            'Cloud-Init (user-data)': { gen: cloudInitGen, ext: '', filename: 'user-data' },
            'Windows Autounattend.xml': { gen: autounattendGen, ext: 'xml', filename: 'autounattend.xml' },
            'Proxmox Answer File (answer.toml)': { gen: proxmoxGen, ext: 'toml', filename: 'answer.toml' }
        };

        if (type && generators[type]) {
            const { gen, filename } = generators[type];
            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(rootPath || '', filename))
            });

            if (saveUri) {
                try {
                    await gen.generate(saveUri.fsPath);
                    vscode.window.showInformationMessage(`✅ Generated ${filename}`);
                    logger.info('Config', `Generated ${filename} at ${saveUri.fsPath}`);
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Generation Failed: ${e.message}`);
                }
            }
        }
    });

    // ==================== PROFILE COMMANDS ====================

    const disposableCreateProfile = vscode.commands.registerCommand('usb-multitool.createProfile', async () => {
        await profileProvider.createProfile();
    });

    const disposableEditProfile = vscode.commands.registerCommand('usb-multitool.editProfile', async (item) => {
        await profileProvider.editProfile(item);
    });

    const disposableDeleteProfile = vscode.commands.registerCommand('usb-multitool.deleteProfile', async (item) => {
        await profileProvider.deleteProfile(item);
    });

    const disposableDuplicateProfile = vscode.commands.registerCommand('usb-multitool.duplicateProfile', async (item) => {
        await profileProvider.duplicateProfile(item);
    });

    const disposableApplyProfile = vscode.commands.registerCommand('usb-multitool.applyProfile', async (item) => {
        await profileProvider.applyProfile(item);
    });

    const disposableRefreshProfiles = vscode.commands.registerCommand('usb-multitool.refreshProfiles', () => {
        profileProvider.refresh();
    });

    // TEMPLATE COMMANDS
    const disposableCreateFromTemplate = vscode.commands.registerCommand('usb-multitool.createFromTemplate', async () => {
        const template = await templateManager.showGallery();
        if (template) {
            await templateManager.createFromTemplate(template.id, rootPath);
            profileProvider.refresh();
        }
    });

    const disposableShowTemplateGallery = vscode.commands.registerCommand('usb-multitool.showTemplateGallery', async () => {
        const template = await templateManager.showGallery();
        if (template) {
            const action = await vscode.window.showInformationMessage(
                `Template: ${template.name}\n\n${template.description}`,
                'Create Profile',
                'View Details'
            );
            if (action === 'Create Profile') {
                await templateManager.createFromTemplate(template.id, rootPath);
                profileProvider.refresh();
            }
        }
    });

    // UPDATE CATALOG
    const disposableUpdateCatalog = vscode.commands.registerCommand('usb-multitool.updateCatalog', async () => {
        const catalogPath = path.join(rootPath || context.extensionPath, 'src', 'data', 'iso-catalog.json');

        try {
            const success = await catalogUpdater.updateLocalCatalog(catalogPath);
            if (success) {
                vscode.window.showInformationMessage('✅ ISO Catalog updated!');
                logger.info('Catalog', 'Updated from remote');
            } else {
                vscode.window.showWarningMessage('Could not fetch remote catalog.');
                logger.warn('Catalog', 'Remote fetch failed');
            }
        } catch (e: any) {
            vscode.window.showErrorMessage(`Catalog update failed: ${e.message}`);
        }
    });

    // Auto-update catalog on activation (background)
    const catalogPath = path.join(rootPath || context.extensionPath, 'src', 'data', 'iso-catalog.json');
    catalogUpdater.autoUpdate(catalogPath).catch(() => {
        // Silent fail
    });

    // Listen for catalog updates
    catalogUpdater.onCatalogUpdated((updates) => {
        logger.info('Catalog', `Catalog updated: ${updates.length} entries`);
    });

    // SHOW LOGS
    const disposableShowLogs = vscode.commands.registerCommand('usb-multitool.showLogs', () => {
        logger.show();
    });

    // HEALTH CHECK
    const disposableHealthCheck = vscode.commands.registerCommand('usb-multitool.healthCheck', async (item?: any) => {
        let device: DiskInfo | undefined;

        if (item?.disk) {
            device = item.disk;
        } else {
            const devicePick = await vscode.window.showQuickPick<DiskQuickPickItem>(
                deviceProvider.getDeviceQuickPicks(),
                { placeHolder: 'Select USB device for health check' }
            );
            device = devicePick?.disk;
        }

        if (device) {
            try {
                logger.info('HealthCheck', `Starting quick health check on ${device.id}`);
                const result = await healthCheckEngine.quickCheck(device);
                
                if (result.passed) {
                    vscode.window.showInformationMessage(
                        `✅ Health check passed! Read speed: ${result.readSpeed.toFixed(1)} MB/s`
                    );
                } else {
                    vscode.window.showWarningMessage(
                        `⚠️ Health check found ${result.errors} errors. Review terminal output.`
                    );
                }
                
                logger.info('HealthCheck', `Completed: ${result.passed ? 'PASSED' : 'FAILED'}`, {
                    deviceId: device.id,
                    metadata: {
                        passed: result.passed,
                        readSpeed: result.readSpeed,
                        errors: result.errors,
                        warnings: result.warnings,
                        details: result.details
                    }
                });
            } catch (e: any) {
                vscode.window.showErrorMessage(`Health check failed: ${e.message}`);
                logger.error('HealthCheck', `Failed: ${e.message}`);
            }
        }
    });

    const disposableHealthCheckFull = vscode.commands.registerCommand('usb-multitool.healthCheckFull', async () => {
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(
            deviceProvider.getDeviceQuickPicks(),
            { placeHolder: 'Select USB device for full health check (SLOW)' }
        );

        if (device?.disk) {
            try {
                logger.info('HealthCheck', `Starting full health check on ${device.disk.id}`);
                const result = await healthCheckEngine.fullCheck(device.disk);
                vscode.window.showInformationMessage(
                    `✅ Full health check completed. Duration: ${Math.round(result.details.duration)}s`
                );
                logger.info('HealthCheck', 'Full check completed', {
                    deviceId: device.disk.id,
                    metadata: {
                        passed: result.passed,
                        readSpeed: result.readSpeed,
                        errors: result.errors,
                        warnings: result.warnings,
                        details: result.details
                    }
                });
            } catch (e: any) {
                if (e.message !== 'Health check canceled by user') {
                    vscode.window.showErrorMessage(`Health check failed: ${e.message}`);
                    logger.error('HealthCheck', `Failed: ${e.message}`);
                }
            }
        }
    });

    // ==================== REGISTER ALL ====================

    context.subscriptions.push(
        disposableScan,
        disposableFlash,
        disposableFlashWizard,
        disposableTestBoot,
        disposableInstallVentoy,
        disposableBackup,
        disposableRestore,
        disposableCopyVentoy,
        disposableDownloadIso,
        disposableGenerateConfig,
        disposableUpdateCatalog,
        disposableShowLogs,
        // Profile commands
        disposableCreateProfile,
        disposableEditProfile,
        disposableDeleteProfile,
        disposableDuplicateProfile,
        disposableApplyProfile,
        disposableRefreshProfiles,
        // Template commands
        disposableCreateFromTemplate,
        disposableShowTemplateGallery,
        // Health check commands
        disposableHealthCheck,
        disposableHealthCheckFull
    );

    // Cleanup on deactivate
    context.subscriptions.push({
        dispose: () => {
            jobManager.dispose();
            logger.dispose();
        }
    });
}

export function deactivate() {}
