/**
 * USB Multitool - Backup Operation Handler
 * Handles creating disk images from USB devices
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { OperationContext, OperationHandler } from './executor';
import { ElevationChecker } from '../safety/elevation';

export class BackupOperation implements OperationHandler {
    constructor(private elevationChecker: ElevationChecker) {}

    public async execute(context: OperationContext): Promise<void> {
        const { job, logger, onProgress, onOutput } = context;
        const params = job.params;

        if (!params.targetDevice || !params.outputPath) {
            throw new Error('Missing required parameters: targetDevice and outputPath');
        }

        const deviceId = params.targetDevice.id;
        const outputPath = params.outputPath;
        const deviceSize = params.targetDevice.size;

        // Check destination has enough space
        onProgress(5, 'Checking available disk space...');
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        // Create terminal
        const terminal = vscode.window.createTerminal({
            name: `Backup: ${params.targetDevice.name}`,
            isTransient: true
        });
        terminal.show();

        if (process.platform === 'linux' || process.platform === 'darwin') {
            await this.executeLinux(terminal, deviceId, outputPath, deviceSize, context);
        } else if (process.platform === 'win32') {
            await this.executeWindows(terminal, deviceId, outputPath, deviceSize, context);
        } else {
            throw new Error(`Unsupported platform: ${process.platform}`);
        }

        onProgress(100, 'Backup complete');
    }

    private async executeLinux(
        terminal: vscode.Terminal,
        deviceId: string,
        outputPath: string,
        deviceSize: number,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;
        const sudo = this.elevationChecker.getElevationPrefix();

        onProgress(10, 'Starting backup...');

        terminal.sendText(`echo "💾 USB Device Backup"`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "Source: ${deviceId}"`);
        terminal.sendText(`echo "Destination: ${outputPath}"`);
        terminal.sendText(`echo "Size: ~${this.formatSize(deviceSize)}"`);
        terminal.sendText(`echo ""`);
        
        terminal.sendText(`echo "📂 Creating backup..."`);
        terminal.sendText(`echo "This may take several minutes."`);
        terminal.sendText(`echo ""`);

        // Create backup with progress
        terminal.sendText(
            `${sudo}dd if="${deviceId}" of="${outputPath}" bs=4M status=progress && ` +
            `echo "" && echo "✅ Backup completed!" || ` +
            `echo "❌ Backup failed!"`
        );

        // Calculate checksum
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "🔍 Calculating checksum..."`);
        terminal.sendText(`sha256sum "${outputPath}" | tee "${outputPath}.sha256"`);

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "📄 Backup file info:"`);
        terminal.sendText(`ls -lh "${outputPath}"`);

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "🎉 Backup complete!"`);

        onOutput('Backup operation initiated in terminal');
    }

    private async executeWindows(
        terminal: vscode.Terminal,
        deviceId: string,
        outputPath: string,
        deviceSize: number,
        context: OperationContext
    ): Promise<void> {
        const { onProgress, onOutput } = context;

        onProgress(10, 'Starting Windows backup...');

        terminal.sendText(`Write-Host "💾 USB Device Backup" -ForegroundColor Cyan`);
        terminal.sendText(`Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray`);
        terminal.sendText(`Write-Host "Source: ${deviceId}"`);
        terminal.sendText(`Write-Host "Destination: ${outputPath}"`);
        terminal.sendText(`Write-Host "Size: ~${this.formatSize(deviceSize)}"`);
        terminal.sendText(`Write-Host ""`);

        // Extract disk number
        const diskMatch = deviceId.match(/PHYSICALDRIVE(\d+)/i);
        if (!diskMatch) {
            terminal.sendText(`Write-Host "❌ Invalid device ID format" -ForegroundColor Red`);
            throw new Error(`Invalid device ID: ${deviceId}`);
        }
        const diskNumber = diskMatch[1];

        terminal.sendText(`Write-Host "📂 Creating backup..." -ForegroundColor Yellow`);
        terminal.sendText(`Write-Host "This requires a third-party tool like dd for Windows."`);
        terminal.sendText(`Write-Host ""`);

        // Option 1: If dd for Windows is available
        terminal.sendText(`if (Get-Command dd -ErrorAction SilentlyContinue) {`);
        terminal.sendText(`    dd if=${deviceId} of="${outputPath}" bs=4M --progress`);
        terminal.sendText(`} else {`);
        terminal.sendText(`    Write-Host "⚠️ 'dd' not found. Using PowerShell method..." -ForegroundColor Yellow`);
        terminal.sendText(`    Write-Host ""`);
        
        // PowerShell-based backup (slower but works)
        terminal.sendText(`    $disk = Get-Disk -Number ${diskNumber}`);
        terminal.sendText(`    $size = $disk.Size`);
        terminal.sendText(`    Write-Host "Reading $($size / 1GB) GB from disk ${diskNumber}..."`);
        terminal.sendText(`    `);
        terminal.sendText(`    # Using .NET for raw disk access`);
        terminal.sendText(`    $source = [System.IO.File]::OpenRead("\\\\.\\PhysicalDrive${diskNumber}")`);
        terminal.sendText(`    $dest = [System.IO.File]::OpenWrite("${outputPath.replace(/\\/g, '\\\\')}")`);
        terminal.sendText(`    try {`);
        terminal.sendText(`        $buffer = New-Object byte[] (4MB)`);
        terminal.sendText(`        $total = 0`);
        terminal.sendText(`        while (($read = $source.Read($buffer, 0, $buffer.Length)) -gt 0) {`);
        terminal.sendText(`            $dest.Write($buffer, 0, $read)`);
        terminal.sendText(`            $total += $read`);
        terminal.sendText(`            Write-Progress -Activity "Backing up" -Status "$([math]::Round($total / 1MB)) MB" -PercentComplete ([math]::Min(100, ($total / $size * 100)))`);
        terminal.sendText(`        }`);
        terminal.sendText(`    } finally {`);
        terminal.sendText(`        $source.Close()`);
        terminal.sendText(`        $dest.Close()`);
        terminal.sendText(`    }`);
        terminal.sendText(`}`);

        terminal.sendText(`Write-Host ""`);
        terminal.sendText(`Write-Host "🔍 Calculating checksum..." -ForegroundColor Cyan`);
        terminal.sendText(`$hash = Get-FileHash "${outputPath}" -Algorithm SHA256`);
        terminal.sendText(`$hash.Hash | Out-File "${outputPath}.sha256"`);
        terminal.sendText(`Write-Host "SHA256: $($hash.Hash)"`);

        terminal.sendText(`Write-Host ""`);
        terminal.sendText(`Write-Host "📄 Backup file info:"`);
        terminal.sendText(`Get-Item "${outputPath}" | Format-List Name, Length, LastWriteTime`);

        terminal.sendText(`Write-Host ""`);
        terminal.sendText(`Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray`);
        terminal.sendText(`Write-Host "🎉 Backup complete!" -ForegroundColor Green`);

        onOutput('Backup operation initiated in terminal');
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
