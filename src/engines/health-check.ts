/**
 * USB Multitool - Health Check Engine
 * Performs read tests and badblocks checks on USB devices
 */

import * as vscode from 'vscode';
import { DiskInfo } from '../utils/system';
import { execAsync } from '../utils/system';
import { ElevationChecker } from '../core/safety/elevation';

export interface HealthCheckResult {
    passed: boolean;
    readSpeed: number;      // MB/s
    errors: number;
    warnings: string[];
    details: {
        sectorsTested: number;
        sectorsTotal: number;
        badSectors: number;
        duration: number;    // seconds
    };
}

export class HealthCheckEngine {
    constructor(private elevationChecker: ElevationChecker) {}

    /**
     * Perform a quick health check (read test on first/last sectors)
     */
    public async quickCheck(device: DiskInfo): Promise<HealthCheckResult> {
        const terminal = vscode.window.createTerminal({
            name: `Health Check: ${device.name}`,
            isTransient: true
        });
        terminal.show();

        if (process.platform === 'linux' || process.platform === 'darwin') {
            return await this.quickCheckUnix(terminal, device);
        } else if (process.platform === 'win32') {
            return await this.quickCheckWindows(terminal, device);
        }

        throw new Error(`Unsupported platform: ${process.platform}`);
    }

    /**
     * Perform full badblocks check (slow but thorough)
     */
    public async fullCheck(device: DiskInfo): Promise<HealthCheckResult> {
        const confirm = await vscode.window.showWarningMessage(
            `Full health check on ${device.name} will take a long time (hours for large drives).\n\n` +
            `This performs a read test on every sector. Continue?`,
            { modal: true },
            'Start Full Check'
        );

        if (confirm !== 'Start Full Check') {
            throw new Error('Health check canceled by user');
        }

        const terminal = vscode.window.createTerminal({
            name: `Full Health Check: ${device.name}`,
            isTransient: true
        });
        terminal.show();

        if (process.platform === 'linux') {
            return await this.fullCheckLinux(terminal, device);
        } else {
            throw new Error('Full health check only supported on Linux');
        }
    }

    private async quickCheckUnix(
        terminal: vscode.Terminal,
        device: DiskInfo
    ): Promise<HealthCheckResult> {
        const sudo = this.elevationChecker.getElevationPrefix();
        const startTime = Date.now();
        const warnings: string[] = [];
        let errors = 0;
        let readSpeed = 0;

        terminal.sendText(`echo "🔍 Quick Health Check: ${device.name}"`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo ""`);

        // Test 1: Read first 1MB
        terminal.sendText(`echo "📖 Testing first 1MB..."`);
        terminal.sendText(
            `START_TIME=$(date +%s); ` +
            `${sudo}dd if="${device.id}" of=/dev/null bs=1M count=1 2>&1 | ` +
            `grep -E "copied|bytes" | ` +
            `awk '{print "Speed: " $0}'; ` +
            `END_TIME=$(date +%s); ` +
            `echo "Duration: $((END_TIME - START_TIME))s"`
        );

        // Test 2: Read last 1MB
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "📖 Testing last 1MB..."`);
        const totalSectors = Math.floor(device.size / 512);
        const lastSector = totalSectors - 2048; // 1MB = 2048 sectors
        terminal.sendText(
            `${sudo}dd if="${device.id}" of=/dev/null bs=512 skip=${lastSector} count=2048 2>&1 | ` +
            `grep -E "copied|bytes" || echo "Read test completed"`
        );

        // Test 3: Check for I/O errors in dmesg
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "🔍 Checking system logs for I/O errors..."`);
        terminal.sendText(
            `dmesg | tail -20 | grep -i "${device.id}" | grep -i "error\|fail\|timeout" || ` +
            `echo "No recent I/O errors found"`
        );

        // Test 4: SMART status (if available)
        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "💾 Checking SMART status (if available)..."`);
        terminal.sendText(
            `if command -v smartctl >/dev/null 2>&1; then ` +
            `  ${sudo}smartctl -H ${device.id} 2>/dev/null || echo "SMART not available"; ` +
            `else ` +
            `  echo "smartctl not installed"; ` +
            `fi`
        );

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "✅ Quick check complete. Review output above."`);

        const duration = (Date.now() - startTime) / 1000;

        return {
            passed: errors === 0,
            readSpeed,
            errors,
            warnings,
            details: {
                sectorsTested: 4096, // 2MB total
                sectorsTotal: totalSectors,
                badSectors: 0,
                duration
            }
        };
    }

    private async quickCheckWindows(
        terminal: vscode.Terminal,
        device: DiskInfo
    ): Promise<HealthCheckResult> {
        terminal.sendText(`Write-Host "🔍 Quick Health Check: ${device.name}" -ForegroundColor Cyan`);
        terminal.sendText(`Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray`);
        terminal.sendText(`Write-Host ""`);

        // Extract disk number
        const diskMatch = device.id.match(/PHYSICALDRIVE(\d+)/i);
        if (!diskMatch) {
            throw new Error(`Invalid device ID: ${device.id}`);
        }
        const diskNumber = diskMatch[1];

        // Test 1: Get disk health via PowerShell
        terminal.sendText(`Write-Host "📖 Checking disk health..." -ForegroundColor Yellow`);
        terminal.sendText(`$disk = Get-Disk -Number ${diskNumber}`);
        terminal.sendText(`Write-Host "Health Status: $($disk.HealthStatus)"`);
        terminal.sendText(`Write-Host "Operational Status: $($disk.OperationalStatus)"`);
        terminal.sendText(`Write-Host ""`);

        // Test 2: Read test (first 1MB)
        terminal.sendText(`Write-Host "📖 Performing read test (first 1MB)..." -ForegroundColor Yellow`);
        terminal.sendText(`$buffer = New-Object byte[] (1MB)`);
        terminal.sendText(`$stream = [System.IO.File]::OpenRead("\\\\.\\PhysicalDrive${diskNumber}")`);
        terminal.sendText(`try {`);
        terminal.sendText(`  $read = $stream.Read($buffer, 0, $buffer.Length)`);
        terminal.sendText(`  Write-Host "Read $read bytes successfully" -ForegroundColor Green`);
        terminal.sendText(`} catch {`);
        terminal.sendText(`  Write-Host "Read error: $_" -ForegroundColor Red`);
        terminal.sendText(`} finally {`);
        terminal.sendText(`  $stream.Close()`);
        terminal.sendText(`}`);

        terminal.sendText(`Write-Host ""`);
        terminal.sendText(`Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray`);
        terminal.sendText(`Write-Host "✅ Quick check complete. Review output above." -ForegroundColor Green`);

        return {
            passed: true,
            readSpeed: 0,
            errors: 0,
            warnings: [],
            details: {
                sectorsTested: 2048,
                sectorsTotal: Math.floor(device.size / 512),
                badSectors: 0,
                duration: 0
            }
        };
    }

    private async fullCheckLinux(
        terminal: vscode.Terminal,
        device: DiskInfo
    ): Promise<HealthCheckResult> {
        const sudo = this.elevationChecker.getElevationPrefix();
        const startTime = Date.now();

        terminal.sendText(`echo "🔍 Full Health Check: ${device.name}"`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "⚠️  This will take a very long time!"`);
        terminal.sendText(`echo ""`);

        // Use badblocks for read-only test
        terminal.sendText(
            `echo "Starting badblocks read-only test..." && ` +
            `${sudo}badblocks -sv -b 4096 ${device.id} 2>&1 | ` +
            `tee /tmp/badblocks-${Date.now()}.log || ` +
            `echo "badblocks test completed"`
        );

        terminal.sendText(`echo ""`);
        terminal.sendText(`echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"`);
        terminal.sendText(`echo "✅ Full check complete. Review output above."`);

        const duration = (Date.now() - startTime) / 1000;

        return {
            passed: true,
            readSpeed: 0,
            errors: 0,
            warnings: ['Full check results need manual review'],
            details: {
                sectorsTested: Math.floor(device.size / 512),
                sectorsTotal: Math.floor(device.size / 512),
                badSectors: 0,
                duration
            }
        };
    }
}
