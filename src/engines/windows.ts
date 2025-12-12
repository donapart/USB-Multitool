import { FlashEngine } from './interface';
import * as vscode from 'vscode';
import * as path from 'path';

export interface FlashOptions {
    dryRun?: boolean;
    verify?: boolean;
}

export class WindowsNativeEngine implements FlashEngine {
    async flash(isoPath: string, devicePath: string, options?: FlashOptions): Promise<void> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        let scriptPath = './scripts/windows/create-bootable.ps1';
        
        if (workspaceFolders) {
            scriptPath = path.join(workspaceFolders[0].uri.fsPath, 'scripts', 'windows', 'create-bootable.ps1');
        }

        const terminal = vscode.window.createTerminal(`USB Flash: ${path.basename(isoPath)}`);
        terminal.show();

        if (options?.dryRun) {
            terminal.sendText('Write-Host "=== DRY RUN MODE ===" -ForegroundColor Yellow');
            terminal.sendText(`Write-Host "Would execute:"`);
            terminal.sendText(`Write-Host "  Script: ${scriptPath}"`);
            terminal.sendText(`Write-Host "  ISO: ${isoPath}"`);
            terminal.sendText(`Write-Host "  Target: ${devicePath}"`);
            terminal.sendText('Write-Host ""');
            terminal.sendText('Write-Host "Operations that would be performed:"');
            terminal.sendText('Write-Host "  1. Mount ISO"');
            terminal.sendText('Write-Host "  2. Clean target disk (diskpart)"');
            terminal.sendText('Write-Host "  3. Create GPT partition"');
            terminal.sendText('Write-Host "  4. Format as FAT32"');
            terminal.sendText('Write-Host "  5. Copy files (robocopy)"');
            terminal.sendText('Write-Host ""');
            terminal.sendText('Write-Host "No changes were made (Dry Run)." -ForegroundColor Green');
            return;
        }

        terminal.sendText('Write-Host "Checking Administrator Privileges..."');
        
        let command = `& "${scriptPath}" -IsoPath "${isoPath}" -TargetDiskId "${devicePath}"`;
        
        if (options?.verify) {
            command += ' -Verify';
        }
        
        terminal.sendText(command);
    }
}
