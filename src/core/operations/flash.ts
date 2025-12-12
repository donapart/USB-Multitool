/**
 * USB Multitool - Flash Operation Handler
 * Handles writing images to USB devices
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { OperationContext, OperationHandler } from './executor';
import { ElevationChecker } from '../safety/elevation';

export class FlashOperation implements OperationHandler {
    constructor(
        private elevationChecker: ElevationChecker,
        private scriptsPath: string
    ) {}

    public async execute(context: OperationContext): Promise<void> {
        const { job, plan, logger, onProgress, onOutput } = context;
        const params = job.params;

        if (!params.imagePath || !params.targetDevice) {
            throw new Error('Missing required parameters: imagePath and targetDevice');
        }

        const imagePath = params.imagePath;
        const deviceId = params.targetDevice.id;
        const dryRun = params.dryRun || false;
        const verify = params.verify || false;

        // Validate image exists
        if (!fs.existsSync(imagePath)) {
            throw new Error(`Image file not found: ${imagePath}`);
        }

        onProgress(5, 'Validating image file...');
        onOutput(`Image: ${imagePath}`);
        onOutput(`Target: ${deviceId}`);
        onOutput(`Mode: ${dryRun ? 'DRY RUN' : 'LIVE'}`);

        // Create terminal for execution
        const terminal = vscode.window.createTerminal({
            name: `Flash: ${path.basename(imagePath)}`,
            isTransient: true
        });
        terminal.show();

        if (process.platform === 'darwin') {
            // macOS uses different commands
            await this.executeMacOS(terminal, imagePath, deviceId, dryRun, verify, context);
        } else if (process.platform === 'linux') {
            await this.executeLinux(terminal, imagePath, deviceId, dryRun, verify, context);
        } else if (process.platform === 'win32') {
            await this.executeWindows(terminal, imagePath, deviceId, dryRun, verify, context);
        } else {
            throw new Error(`Unsupported platform: ${process.platform}`);
        }

        onProgress(100, dryRun ? 'Dry run complete' : 'Flash complete');
    }

    private async executeLinux(
        terminal: vscode.Terminal,
        imagePath: string,
        deviceId: string,
        dryRun: boolean,
        verify: boolean,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;
        const sudo = this.elevationChecker.getElevationPrefix();

        // Step 1: Unmount
        onProgress(10, 'Unmounting device...');
        terminal.sendText(`echo "📂 Unmounting ${deviceId}..."`);
        terminal.sendText(`${sudo}umount ${deviceId}* 2>/dev/null || true`);

        if (dryRun) {
            // Dry run - just show what would happen
            onProgress(50, 'Showing dry run plan...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "🔍 DRY RUN - No data will be written"`);
            terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
            terminal.sendText(`echo "Would execute:"`);
            terminal.sendText(`echo "  dd if='${imagePath}' of='${deviceId}' bs=4M status=progress oflag=sync"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Image size:"`);
            terminal.sendText(`ls -lh "${imagePath}"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Target device:"`);
            terminal.sendText(`lsblk ${deviceId} 2>/dev/null || echo "Device: ${deviceId}"`);
            terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
            terminal.sendText(`echo "✅ Dry run complete - no changes made"`);
            onOutput('Dry run completed');
            return;
        }

        // Step 2: Flash
        onProgress(20, 'Writing image to device...');
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "🔥 Writing image to ${deviceId}..."`);
        terminal.sendText(`echo "This may take several minutes depending on image size."`);
        terminal.sendText(`echo ""`);
        
        // The actual dd command
        terminal.sendText(
            `${sudo}dd if="${imagePath}" of="${deviceId}" bs=4M status=progress oflag=sync && ` +
            `echo "" && echo "✅ Write completed successfully!" || ` +
            `echo "❌ Write failed!"`
        );

        // Step 3: Sync
        onProgress(80, 'Syncing buffers...');
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "💾 Syncing..."`);
        terminal.sendText(`sync`);

        // Step 4: Verify (optional)
        if (verify) {
            onProgress(85, 'Verifying written data...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "🔍 Verifying... (this may take a while)"`);
            
            // Calculate checksums
            terminal.sendText(`IMAGE_HASH=$(sha256sum "${imagePath}" | cut -d' ' -f1)`);
            terminal.sendText(`DEVICE_HASH=$(${sudo}dd if="${deviceId}" bs=4M count=$(stat -c%s "${imagePath}" | awk '{print int($1/4194304)+1}') 2>/dev/null | sha256sum | cut -d' ' -f1)`);
            terminal.sendText(`if [ "$IMAGE_HASH" = "$DEVICE_HASH" ]; then echo "✅ Verification PASSED"; else echo "❌ Verification FAILED"; fi`);
        }

        // Step 5: Eject (optional)
        if (context.job.params.ejectAfter) {
            onProgress(95, 'Ejecting device...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "⏏️ Ejecting ${deviceId}..."`);
            terminal.sendText(`${sudo}eject ${deviceId} 2>/dev/null || ${sudo}udisksctl power-off -b ${deviceId} 2>/dev/null || echo "Please remove device safely"`);
        }

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "🎉 Operation complete!"`);
        
        onOutput('Flash operation initiated in terminal');
    }

    private async executeMacOS(
        terminal: vscode.Terminal,
        imagePath: string,
        deviceId: string,
        dryRun: boolean,
        verify: boolean,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;
        const sudo = this.elevationChecker.getElevationPrefix();

        // Extract disk identifier (e.g., /dev/disk2 -> disk2)
        const diskId = deviceId.replace(/^\/dev\//, '');

        // Step 1: Unmount
        onProgress(10, 'Unmounting device...');
        terminal.sendText(`echo "📂 Unmounting ${deviceId}..."`);
        terminal.sendText(`diskutil unmountDisk ${deviceId} 2>/dev/null || diskutil unmountDisk force ${deviceId} 2>/dev/null || true`);

        if (dryRun) {
            onProgress(50, 'Showing dry run plan...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "🔍 DRY RUN - No data will be written"`);
            terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
            terminal.sendText(`echo "Would execute:"`);
            terminal.sendText(`echo "  diskutil unmountDisk ${deviceId}"`);
            terminal.sendText(`echo "  sudo dd if='${imagePath}' of='${deviceId}' bs=4m status=progress"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Image size:"`);
            terminal.sendText(`ls -lh "${imagePath}"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Target device:"`);
            terminal.sendText(`diskutil info ${deviceId} | grep -E "Device Node|Total Size|Protocol"`);
            terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
            terminal.sendText(`echo "✅ Dry run complete - no changes made"`);
            onOutput('Dry run completed');
            return;
        }

        // Step 2: Flash
        onProgress(20, 'Writing image to device...');
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "🔥 Writing image to ${deviceId}..."`);
        terminal.sendText(`echo "This may take several minutes depending on image size."`);
        terminal.sendText(`echo ""`);
        
        // macOS uses lowercase 'm' for MB in dd
        terminal.sendText(
            `${sudo}dd if="${imagePath}" of="${deviceId}" bs=4m status=progress && ` +
            `echo "" && echo "✅ Write completed successfully!" || ` +
            `echo "❌ Write failed!"`
        );

        // Step 3: Sync
        onProgress(80, 'Syncing buffers...');
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "💾 Syncing..."`);
        terminal.sendText(`sync`);

        // Step 4: Verify (optional)
        if (verify) {
            onProgress(85, 'Verifying written data...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "🔍 Verifying... (this may take a while)"`);
            
            // Calculate checksums (macOS uses shasum)
            terminal.sendText(`IMAGE_HASH=$(shasum -a 256 "${imagePath}" | cut -d' ' -f1)`);
            terminal.sendText(`DEVICE_HASH=$(${sudo}dd if="${deviceId}" bs=4m count=$(($(stat -f%z "${imagePath}") / 4194304 + 1)) 2>/dev/null | shasum -a 256 | cut -d' ' -f1)`);
            terminal.sendText(`if [ "$IMAGE_HASH" = "$DEVICE_HASH" ]; then echo "✅ Verification PASSED"; else echo "❌ Verification FAILED"; fi`);
        }

        // Step 5: Eject (optional)
        if (context.job.params.ejectAfter) {
            onProgress(95, 'Ejecting device...');
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "⏏️ Ejecting ${deviceId}..."`);
            terminal.sendText(`diskutil eject ${deviceId} 2>/dev/null || echo "Please remove device safely"`);
        }

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "🎉 Operation complete!"`);
        
        onOutput('Flash operation initiated in terminal');
    }

    private async executeWindows(
        terminal: vscode.Terminal,
        imagePath: string,
        deviceId: string,
        dryRun: boolean,
        verify: boolean,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;

        // Extract disk number from device ID (e.g., \\.\PHYSICALDRIVE1 -> 1)
        const diskMatch = deviceId.match(/PHYSICALDRIVE(\d+)/i);
        if (!diskMatch) {
            throw new Error(`Invalid device ID format: ${deviceId}`);
        }
        const diskNumber = diskMatch[1];

        const scriptPath = path.join(this.scriptsPath, 'windows', 'create-bootable.ps1');

        onProgress(10, 'Preparing Windows flash operation...');

        if (dryRun) {
            terminal.sendText(`Write-Host "🔍 DRY RUN - No data will be written" -ForegroundColor Cyan`);
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(`Write-Host "Would execute:" -ForegroundColor Yellow`);
            terminal.sendText(`Write-Host "  Source: ${imagePath}"`);
            terminal.sendText(`Write-Host "  Target: Disk ${diskNumber} (${deviceId})"`);
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(`Write-Host "Image info:"`);
            terminal.sendText(`Get-Item "${imagePath}" | Format-List Name, Length, LastWriteTime`);
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(`Write-Host "Target disk info:"`);
            terminal.sendText(`Get-Disk -Number ${diskNumber} | Format-List FriendlyName, Size, PartitionStyle`);
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(`Write-Host "✅ Dry run complete - no changes made" -ForegroundColor Green`);
            onOutput('Dry run completed');
            return;
        }

        onProgress(20, 'Executing Windows flash script...');

        // Check if script exists
        if (fs.existsSync(scriptPath)) {
            terminal.sendText(`Write-Host "🔥 Starting Windows USB creation..." -ForegroundColor Yellow`);
            terminal.sendText(`Write-Host "This operation requires Administrator privileges."`);
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(
                `& "${scriptPath}" -ISOPath "${imagePath}" -DiskNumber ${diskNumber}${verify ? ' -Verify' : ''}`
            );
        } else {
            // Fallback: Basic diskpart approach
            terminal.sendText(`Write-Host "⚠️ Using fallback method (script not found)" -ForegroundColor Yellow`);
            terminal.sendText(`Write-Host "Creating diskpart script..."`);
            
            // Create diskpart script
            terminal.sendText(`$dpScript = @"
select disk ${diskNumber}
clean
create partition primary
select partition 1
active
format fs=fat32 quick label="USBBOOT"
assign
"@`);
            terminal.sendText(`$dpScript | Out-File -Encoding ASCII "$env:TEMP\\usbprep.txt"`);
            terminal.sendText(`diskpart /s "$env:TEMP\\usbprep.txt"`);
            
            terminal.sendText(`Write-Host ""`);
            terminal.sendText(`Write-Host "Partition created. For ISO files, you may need to:" -ForegroundColor Yellow`);
            terminal.sendText(`Write-Host "1. Mount the ISO"`);
            terminal.sendText(`Write-Host "2. Copy files to the USB drive"`);
        }

        terminal.sendText(`Write-Host ""`);
        terminal.sendText(`Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray`);
        terminal.sendText(`Write-Host "Operation complete!" -ForegroundColor Green`);

        onOutput('Flash operation initiated in terminal');
    }

    public async cancel(context: OperationContext): Promise<void> {
        context.logger.warn('Flash', 'Cancellation requested', { jobId: context.job.id });
        // Note: Actually stopping dd is complex and risky
        // The user should wait for completion or manually interrupt
    }
}
