import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { DeviceProvider, DiskQuickPickItem } from './providers/devices';
import { ProfileProvider } from './providers/profiles';
import { HistoryProvider } from './providers/history';
import { ActionLogger } from './logging/logger';
import { SafetyGuard } from './security/guard';
import { LinuxDDEngine } from './engines/linux.dd';
import { WindowsNativeEngine } from './engines/windows';
import { QemuEngine } from './engines/qemu';
import { VentoyEngine } from './engines/ventoy/ventoy';
import { IsoDownloader } from './net/downloader';
import { IsoCatalogUpdater } from './net/catalog-updater';
import { CloudInitGenerator } from './generators/cloud-init';
import { AutounattendGenerator } from './generators/autounattend';
import { ProxmoxAnswerFileGenerator } from './generators/proxmox-answer';
import { FlashOptions } from './engines/interface';
import { FlashWizardPanel } from './webview/flash-wizard';

export function activate(context: vscode.ExtensionContext) {
    const rootPath = (vscode.workspace.workspaceFolders && (vscode.workspace.workspaceFolders.length > 0))
		? vscode.workspace.workspaceFolders[0].uri.fsPath : undefined;

    const logger = new ActionLogger(rootPath);
    logger.log('System', 'USB Multitool Activated', 'Info');

	const deviceProvider = new DeviceProvider();
    const profileProvider = new ProfileProvider();
    const historyProvider = new HistoryProvider(logger);
    const safetyGuard = new SafetyGuard();
    const qemuEngine = new QemuEngine();
    const ventoyEngine = new VentoyEngine();
    const downloader = new IsoDownloader();
    const catalogUpdater = new IsoCatalogUpdater();
    const cloudInitGen = new CloudInitGenerator();
    const autounattendGen = new AutounattendGenerator();
    const proxmoxGen = new ProxmoxAnswerFileGenerator();

    // Register Tree Views
	vscode.window.registerTreeDataProvider('usb-multitool.devices', deviceProvider);
    vscode.window.registerTreeDataProvider('usb-multitool.profiles', profileProvider);
    vscode.window.registerTreeDataProvider('usb-multitool.history', historyProvider);

    // ==================== COMMANDS ====================

    // SCAN DEVICES
	let disposableScan = vscode.commands.registerCommand('usb-multitool.scanDevices', async () => {
		vscode.window.showInformationMessage('Scanning for USB Devices...');
        logger.log('Scan', 'Started device scan', 'Info');
        await deviceProvider.refresh();
        logger.log('Scan', 'Device scan completed', 'Success');
	});

    // TEST BOOT (QEMU)
    let disposableTestBoot = vscode.commands.registerCommand('usb-multitool.testBoot', async (item?: any) => {
        let deviceId: string | undefined;
        let deviceLabel: string | undefined;

        if (item && item.deviceId) {
            deviceId = item.deviceId;
            deviceLabel = item.label;
        } else {
            const device = await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
                placeHolder: 'Select USB device to Test Boot'
            });
            if (device) {
                deviceId = device.disk.id;
                deviceLabel = device.label;
            }
        }

        if (deviceId && deviceLabel) {
            logger.log('QEMU', `Attempting test boot on ${deviceId}`, 'Info');
            try {
                await qemuEngine.launch(deviceId);
                logger.log('QEMU', `Launched QEMU for ${deviceId}`, 'Success');
            } catch (e: any) {
                vscode.window.showErrorMessage(`QEMU Start Failed: ${e.message}`);
                logger.log('QEMU', `Failed: ${e.message}`, 'Failed');
            }
        }
    });

    // INSTALL VENTOY
    let disposableInstallVentoy = vscode.commands.registerCommand('usb-multitool.installVentoy', async (item?: any) => {
        const device = item && item.deviceId ? item : await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
            placeHolder: 'Select Device for Ventoy'
        });

        if (device) {
             const deviceId = device.deviceId || device.disk.id;
             
             const confirm = await vscode.window.showWarningMessage(
                `WARNING: Installing Ventoy will ERASE ALL DATA on ${deviceId}. Continue?`,
                { modal: true },
                'Install Ventoy'
             );
             
             if (confirm === 'Install Ventoy') {
                 try {
                     await ventoyEngine.install(deviceId);
                     logger.log('Ventoy', `Started Ventoy Install on ${deviceId}`, 'Info');
                 } catch (e: any) {
                     vscode.window.showErrorMessage(`Ventoy Install Failed: ${e.message}`);
                 }
             }
        }
    });

    // FLASH IMAGE (with Dry-Run & Verify options)
	let disposableFlash = vscode.commands.registerCommand('usb-multitool.flashImage', async () => {
        logger.log('Flash', 'Initiated Flash Image Wizard', 'Info');
        
        // 1. Select Device
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
            placeHolder: 'Select target USB device'
        });
        
        if (!device) {
            logger.log('Flash', 'Cancelled (No device selected)', 'Info');
            return;
        }

        // 2. Safety Check
        const safety = safetyGuard.isSafeToFlash(device.disk);
        if (!safety.safe) {
            vscode.window.showErrorMessage(`BLOCKED: ${safety.reason}`);
            logger.log('Flash', `Blocked: ${safety.reason} on ${device.disk.id}`, 'Failed');
            return;
        }

        // 3. Select Image
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select ISO/Image',
            filters: { 'Images': ['iso', 'img', 'bin', 'vhd'] }
        });
        if (!uri || !uri[0]) {
            logger.log('Flash', 'Cancelled (No image selected)', 'Info');
            return;
        }
        const isoPath = uri[0].fsPath;

        // 4. Options (Dry-Run, Verify)
        const optionsPicked = await vscode.window.showQuickPick([
            { label: '$(flame) Flash Now', description: 'Write image to device', value: 'flash' },
            { label: '$(flame) Flash + Verify', description: 'Write and verify afterwards', value: 'flash-verify' },
            { label: '$(eye) Dry Run', description: 'Show what would happen (no write)', value: 'dry-run' }
        ], { placeHolder: 'Select Flash Mode' });

        if (!optionsPicked) return;

        const flashOptions: FlashOptions = {
            dryRun: optionsPicked.value === 'dry-run',
            verify: optionsPicked.value === 'flash-verify'
        };

        // 5. Confirm (skip for dry-run)
        if (!flashOptions.dryRun) {
            const confirm = await vscode.window.showWarningMessage(
                `WARNING: This will ERASE ALL DATA on ${device.label} (${device.description}).\nTarget: ${device.disk.id}\nImage: ${isoPath}\n\nAre you sure?`,
                { modal: true },
                'Erase and Flash'
            );

            if (confirm !== 'Erase and Flash') {
                logger.log('Flash', 'User declined confirmation', 'Info');
                return;
            }
        }

        vscode.window.showInformationMessage(`Starting ${flashOptions.dryRun ? 'DRY RUN' : 'flash'} process...`);
        logger.log('Flash', `Mode: ${optionsPicked.value}, Image: ${isoPath}, Target: ${device.disk.id}`, 'Info');
        
        if (process.platform === 'linux') {
            try {
                const engine = new LinuxDDEngine();
                await engine.flash(isoPath, device.disk.id, flashOptions);
                logger.log('Flash', 'Flash terminal launched (Linux)', 'Success');
            } catch (e) {
                logger.log('Flash', `Engine Error: ${e}`, 'Failed');
            }
        } else if (process.platform === 'win32') {
            try {
                const engine = new WindowsNativeEngine();
                await engine.flash(isoPath, device.disk.id, flashOptions);
                logger.log('Flash', 'Flash terminal launched (Windows)', 'Success');
            } catch (e) {
                 logger.log('Flash', `Engine Error: ${e}`, 'Failed');
                 vscode.window.showErrorMessage(`Flash Error: ${e}`);
            }
        } else {
            vscode.window.showWarningMessage('Unsupported Platform');
            logger.log('Flash', 'Unsupported Platform', 'Info');
        }
	});

    // BACKUP DEVICE
    let disposableBackup = vscode.commands.registerCommand('usb-multitool.backupDevice', async () => {
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
            placeHolder: 'Select USB device to backup'
        });
        
        if (!device) return;

        const saveUri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(path.join(rootPath || '', 'usb-backup.img')),
            filters: { 'Disk Image': ['img', 'bin'] }
        });

        if (!saveUri) return;

        const terminal = vscode.window.createTerminal('USB Backup');
        terminal.show();
        
        logger.log('Backup', `Backing up ${device.disk.id} to ${saveUri.fsPath}`, 'Info');

        if (process.platform === 'linux') {
            terminal.sendText(`echo "Backing up ${device.disk.id}..."`);
            terminal.sendText(`sudo dd if="${device.disk.id}" of="${saveUri.fsPath}" bs=4M status=progress`);
            terminal.sendText(`echo "Backup complete: ${saveUri.fsPath}"`);
        } else if (process.platform === 'win32') {
            // Windows: Use wmic or third-party tool. For simplicity, show instructions.
            terminal.sendText('Write-Host "Windows Backup:" -ForegroundColor Yellow');
            terminal.sendText(`Write-Host "Use: dd for Windows or similar tool"`);
            terminal.sendText(`Write-Host "Source: ${device.disk.id}"`);
            terminal.sendText(`Write-Host "Destination: ${saveUri.fsPath}"`);
            // TODO: Implement actual Windows backup with dd for Windows or WMI
        }
    });

    // RESTORE DEVICE
    let disposableRestore = vscode.commands.registerCommand('usb-multitool.restoreDevice', async () => {
        // 1. Select Image
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select Backup Image',
            filters: { 'Disk Image': ['img', 'bin', 'iso'] }
        });
        if (!uri || !uri[0]) return;

        // 2. Select Device
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
            placeHolder: 'Select target USB device to restore to'
        });
        if (!device) return;

        // 3. Safety
        const safety = safetyGuard.isSafeToFlash(device.disk);
        if (!safety.safe) {
            vscode.window.showErrorMessage(`BLOCKED: ${safety.reason}`);
            return;
        }

        // 4. Confirm
        const confirm = await vscode.window.showWarningMessage(
            `WARNING: This will OVERWRITE ALL DATA on ${device.disk.id}!\nRestore from: ${uri[0].fsPath}`,
            { modal: true },
            'Restore'
        );

        if (confirm === 'Restore') {
            const terminal = vscode.window.createTerminal('USB Restore');
            terminal.show();
            logger.log('Restore', `Restoring ${uri[0].fsPath} to ${device.disk.id}`, 'Info');

            if (process.platform === 'linux') {
                terminal.sendText(`echo "Restoring ${uri[0].fsPath} to ${device.disk.id}..."`);
                terminal.sendText(`sudo dd if="${uri[0].fsPath}" of="${device.disk.id}" bs=4M status=progress oflag=sync`);
                terminal.sendText(`echo "Restore complete!"`);
            } else if (process.platform === 'win32') {
                terminal.sendText('Write-Host "Windows Restore:" -ForegroundColor Yellow');
                terminal.sendText(`Write-Host "Source: ${uri[0].fsPath}"`);
                terminal.sendText(`Write-Host "Target: ${device.disk.id}"`);
                // Similar to backup, needs dd for Windows
            }
        }
    });

    // COPY ISO TO VENTOY
    let disposableCopyVentoy = vscode.commands.registerCommand('usb-multitool.copyToVentoy', async () => {
        const device = await vscode.window.showQuickPick<DiskQuickPickItem>(deviceProvider.getDeviceQuickPicks(), {
            placeHolder: 'Select Ventoy Stick (Destination)'
        });
        
        if (!device) return;
        
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select ISO to add',
            filters: { 'Images': ['iso', 'img'] }
        });
        if (!uri || !uri[0]) return;
        
        const mountPoint = device.disk.mountpoint;
        if (!mountPoint || mountPoint === 'No Mount') {
             vscode.window.showErrorMessage('Device must be mounted to copy ISOs. Please mount it first.');
             return;
        }

        try {
            logger.log('Ventoy', `Copying ${uri[0].fsPath} to ${mountPoint}`, 'Info');
            await ventoyEngine.copyIso(uri[0].fsPath, mountPoint);
            vscode.window.showInformationMessage('ISO Copied Successfully!');
            logger.log('Ventoy', `Copy complete`, 'Success');
        } catch (e: any) {
            vscode.window.showErrorMessage(`Copy Failed: ${e}`);
            logger.log('Ventoy', `Copy Failed: ${e}`, 'Failed');
        }
    });

    // DOWNLOAD ISO
    let disposableDownloadIso = vscode.commands.registerCommand('usb-multitool.downloadIso', async () => {
        const catalogPath = path.join(context.extensionPath, 'src', 'data', 'iso-catalog.json');
        
        let catalog: any[] = [];
        try {
            if (fs.existsSync(catalogPath)) {
                catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
            } else {
                const devPath = path.join(rootPath || '', 'src', 'data', 'iso-catalog.json');
                 if (fs.existsSync(devPath)) {
                    catalog = JSON.parse(fs.readFileSync(devPath, 'utf8'));
                }
            }
        } catch (e) {
            logger.log('Download', 'Failed to load catalog', 'Failed');
        }

        const picked = await vscode.window.showQuickPick(catalog.map(c => ({
            label: c.name,
            description: c.category,
            detail: c.url,
            iso: c
        })), { placeHolder: 'Select ISO to Download' });

        if (picked) {
            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(rootPath || '', picked.iso.name + '.iso')),
                filters: { 'ISO': ['iso'] }
            });

            if (saveUri) {
                try {
                    logger.log('Download', `Downloading ${picked.iso.name}`, 'Info');
                    await downloader.download(picked.iso.url, saveUri.fsPath, picked.iso.checksum || undefined, picked.iso.checksumType);
                    vscode.window.showInformationMessage(`Download Complete: ${picked.iso.name}`);
                    logger.log('Download', `Finished ${picked.iso.name}`, 'Success');
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Download Failed: ${e.message}`);
                    logger.log('Download', `Failed: ${e.message}`, 'Failed');
                }
            }
        }
    });

    // GENERATE CONFIG
    let disposableGenerateConfig = vscode.commands.registerCommand('usb-multitool.generateConfig', async () => {
        const type = await vscode.window.showQuickPick([
            'Cloud-Init (user-data)',
            'Windows Autounattend.xml',
            'Proxmox Answer File (answer.toml)'
        ], { placeHolder: 'Select Config Type' });
        
        if (type === 'Cloud-Init (user-data)') {
            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(rootPath || '', 'user-data')),
                filters: { 'YAML': ['yaml', 'yml', ''] }
            });
            
            if (saveUri) {
                try {
                    await cloudInitGen.generate(saveUri.fsPath);
                    vscode.window.showInformationMessage(`Generated Cloud-Init config at ${saveUri.fsPath}`);
                    logger.log('Config', `Generated user-data at ${saveUri.fsPath}`, 'Success');
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Generation Failed: ${e.message}`);
                }
            }
        } else if (type === 'Windows Autounattend.xml') {
            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(rootPath || '', 'autounattend.xml')),
                filters: { 'XML': ['xml'] }
            });
            
            if (saveUri) {
                try {
                    await autounattendGen.generate(saveUri.fsPath);
                    vscode.window.showInformationMessage(`Generated Autounattend.xml at ${saveUri.fsPath}`);
                    vscode.window.showInformationMessage('Copy this file to the root of your Windows USB stick.');
                    logger.log('Config', `Generated autounattend.xml at ${saveUri.fsPath}`, 'Success');
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Generation Failed: ${e.message}`);
                }
            }
        } else if (type === 'Proxmox Answer File (answer.toml)') {
            const saveUri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(path.join(rootPath || '', 'answer.toml')),
                filters: { 'TOML': ['toml'] }
            });
            
            if (saveUri) {
                try {
                    await proxmoxGen.generate(saveUri.fsPath);
                    vscode.window.showInformationMessage(`Generated answer.toml at ${saveUri.fsPath}`);
                    vscode.window.showInformationMessage('Copy this file to the root of your Proxmox USB stick.');
                    logger.log('Config', `Generated answer.toml at ${saveUri.fsPath}`, 'Success');
                } catch (e: any) {
                    vscode.window.showErrorMessage(`Generation Failed: ${e.message}`);
                }
            }
        }
    });

    // FLASH WIZARD (Webview)
    let disposableFlashWizard = vscode.commands.registerCommand('usb-multitool.flashWizard', async () => {
        logger.log('Wizard', 'Opening Flash Wizard', 'Info');
        
        // Get devices
        let devices: any[] = [];
        if (process.platform === 'win32') {
            const { WindowsDiscovery } = await import('./discovery/windows');
            devices = await new WindowsDiscovery().scan();
        } else if (process.platform === 'linux') {
            const { LinuxDiscovery } = await import('./discovery/linux');
            devices = await new LinuxDiscovery().scan();
        }
        
        FlashWizardPanel.createOrShow(
            context.extensionUri,
            devices,
            async (device, imagePath, options) => {
                // Safety check
                const safety = safetyGuard.isSafeToFlash(device);
                if (!safety.safe) {
                    vscode.window.showErrorMessage(`BLOCKED: ${safety.reason}`);
                    return;
                }
                
                const flashOpts: FlashOptions = {
                    dryRun: options.dryRun,
                    verify: options.verify
                };
                
                if (process.platform === 'linux') {
                    const engine = new LinuxDDEngine();
                    await engine.flash(imagePath, device.id, flashOpts);
                } else if (process.platform === 'win32') {
                    const engine = new WindowsNativeEngine();
                    await engine.flash(imagePath, device.id, flashOpts);
                }
                
                logger.log('Wizard', `Flash initiated: ${imagePath} -> ${device.id}`, 'Success');
            }
        );
    });

    // UPDATE CATALOG
    let disposableUpdateCatalog = vscode.commands.registerCommand('usb-multitool.updateCatalog', async () => {
        const catalogPath = path.join(rootPath || context.extensionPath, 'src', 'data', 'iso-catalog.json');
        
        try {
            const success = await catalogUpdater.updateLocalCatalog(catalogPath);
            if (success) {
                vscode.window.showInformationMessage('ISO Catalog updated successfully!');
                logger.log('Catalog', 'Updated from remote', 'Success');
            } else {
                vscode.window.showWarningMessage('Could not fetch remote catalog. Using local version.');
                logger.log('Catalog', 'Remote fetch failed', 'Failed');
            }
        } catch (e: any) {
            vscode.window.showErrorMessage(`Catalog update failed: ${e.message}`);
        }
    });

    // ==================== REGISTER ALL ====================
	context.subscriptions.push(disposableScan);
    context.subscriptions.push(disposableTestBoot);
    context.subscriptions.push(disposableInstallVentoy);
    context.subscriptions.push(disposableFlash);
    context.subscriptions.push(disposableBackup);
    context.subscriptions.push(disposableRestore);
    context.subscriptions.push(disposableCopyVentoy);
    context.subscriptions.push(disposableDownloadIso);
    context.subscriptions.push(disposableGenerateConfig);
    context.subscriptions.push(disposableUpdateCatalog);
    context.subscriptions.push(disposableFlashWizard);
}

export function deactivate() {}
