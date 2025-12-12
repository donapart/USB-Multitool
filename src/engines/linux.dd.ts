import { FlashEngine } from './interface';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

export interface FlashOptions {
    dryRun?: boolean;
    verify?: boolean;
}

export class LinuxDDEngine implements FlashEngine {
    async flash(isoPath: string, devicePath: string, options?: FlashOptions): Promise<void> {
        const terminal = vscode.window.createTerminal(`USB Flash: ${path.basename(isoPath)}`);
        terminal.show();

        if (options?.dryRun) {
            // Dry Run: Show what would happen
            const stat = fs.statSync(isoPath);
            terminal.sendText(`echo "=== DRY RUN MODE ==="`);
            terminal.sendText(`echo "Would execute:"`);
            terminal.sendText(`echo "  sudo dd if=\\"${isoPath}\\" of=\\"${devicePath}\\" bs=4M status=progress oflag=sync"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Source: ${isoPath}"`);
            terminal.sendText(`echo "Size: ${(stat.size / 1024 / 1024).toFixed(2)} MB"`);
            terminal.sendText(`echo "Target: ${devicePath}"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "No changes were made (Dry Run)."`);
            return;
        }

        // Real Flash
        const command = `sudo dd if="${isoPath}" of="${devicePath}" bs=4M status=progress oflag=sync`;
        
        terminal.sendText(`echo "Starting Flash Process..."`);
        terminal.sendText(command);

        if (options?.verify) {
            // After dd, run a verification (read back and compare)
            // This is tricky in terminal mode. We'll add a follow-up hash check.
            const stat = fs.statSync(isoPath);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Verifying write (comparing ${stat.size} bytes)..."`);
            terminal.sendText(`SOURCE_HASH=$(head -c ${stat.size} "${isoPath}" | sha256sum | cut -d ' ' -f1)`);
            terminal.sendText(`DEST_HASH=$(sudo head -c ${stat.size} "${devicePath}" | sha256sum | cut -d ' ' -f1)`);
            terminal.sendText(`echo "Source Hash: $SOURCE_HASH"`);
            terminal.sendText(`echo "Device Hash: $DEST_HASH"`);
            terminal.sendText(`if [ "$SOURCE_HASH" = "$DEST_HASH" ]; then echo "✓ VERIFICATION PASSED"; else echo "✗ VERIFICATION FAILED!"; fi`);
        }
    }
}
