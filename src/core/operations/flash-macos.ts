/**
 * USB Multitool - macOS Flash Operation Handler
 * Handles writing images to USB devices on macOS using diskutil + dd
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { OperationContext, OperationHandler } from './executor';
import { ElevationChecker } from '../safety/elevation';
import { ProgressParser } from '../../utils/progress-parser';

export class MacOSFlashOperation implements OperationHandler {
    constructor(private elevationChecker: ElevationChecker) {}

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

        // Get image size for progress tracking
        const imageSize = await ProgressParser.getImageSize(imagePath);
        if (imageSize) {
            onOutput(`Image size: ${this.formatSize(imageSize)}`);
        }

        // Create terminal for execution
        const terminal = vscode.window.createTerminal({
            name: `Flash: ${path.basename(imagePath)}`,
            isTransient: true
        });
        terminal.show();

        await this.executeMacOS(terminal, imagePath, deviceId, dryRun, verify, imageSize, context);
    }

    private async executeMacOS(
        terminal: vscode.Terminal,
        imagePath: string,
        deviceId: string,
        dryRun: boolean,
        verify: boolean,
        imageSize: number | undefined,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;

        // Extract disk identifier (e.g., /dev/disk2 -> disk2)
        const diskId = deviceId.replace(/^\/dev\//, '');

        // Step 1: Unmount
        onProgress(10, 'Unmounting device...');
        terminal.sendText(`echo "📂 Unmounting ${deviceId}..."`);
        terminal.sendText(`diskutil unmountDisk ${deviceId} 2>/dev/null || diskutil unmountDisk force ${deviceId} 2>/dev/null || true`);

        if (dryRun) {
            // Dry run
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
            `sudo dd if="${imagePath}" of="${deviceId}" bs=4m status=progress && ` +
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
            terminal.sendText(`IMAGE_HASH=$(shasum -a 256 "${imagePath}" | cut -d' ' -f1)`);
            terminal.sendText(`DEVICE_HASH=$(sudo dd if="${deviceId}" bs=4m count=$(($(stat -f%z "${imagePath}") / 4194304 + 1)) 2>/dev/null | shasum -a 256 | cut -d' ' -f1)`);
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

    private formatSize(bytes: number): string {
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let i = 0;
        let size = bytes;
        while (size >= 1024 && i < units.length - 1) {
            size /= 1024;
            i++;
        }
        return `${size.toFixed(1)} ${units[i]}`;
    }
}
