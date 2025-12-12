/**
 * USB Multitool - Elevation Checker
 * Detect admin privileges and handle elevation on Windows/Linux
 */

import * as vscode from 'vscode';
import { execSync } from 'child_process';
import { StructuredLogger } from '../logging/structured-logger';
import { RemoteDetector } from '../../utils/remote-detector';

export interface ElevationStatus {
    isElevated: boolean;
    canElevate: boolean;
    platform: NodeJS.Platform;
    method?: 'sudo' | 'pkexec' | 'runas' | 'uac';
    error?: string;
}

export class ElevationChecker {
    private cachedStatus: ElevationStatus | null = null;

    constructor(private logger?: StructuredLogger) {}

    /**
     * Check if current process has elevated privileges
     */
    public isElevated(): boolean {
        return this.getStatus().isElevated;
    }

    /**
     * Get detailed elevation status
     */
    public getStatus(): ElevationStatus {
        if (this.cachedStatus) {
            return this.cachedStatus;
        }

        const platform = process.platform;
        let status: ElevationStatus = {
            isElevated: false,
            canElevate: true,
            platform
        };

        try {
            if (platform === 'win32') {
                status = this.checkWindowsElevation();
            } else if (platform === 'linux' || platform === 'darwin') {
                status = this.checkUnixElevation();
            } else {
                status.canElevate = false;
                status.error = `Unknown platform: ${platform}`;
            }
        } catch (e: any) {
            status.error = e.message;
            this.logger?.warn('Elevation', `Failed to check elevation: ${e.message}`);
        }

        this.cachedStatus = status;
        return status;
    }

    /**
     * Clear cached status (call if user might have elevated)
     */
    public clearCache(): void {
        this.cachedStatus = null;
    }

    /**
     * Show user-friendly dialog explaining elevation requirement
     */
    public async promptForElevation(operation: string): Promise<boolean> {
        const status = this.getStatus();

        if (status.isElevated) {
            return true; // Already elevated
        }

        const message = this.getElevationMessage(status, operation);
        const action = this.getElevationAction(status);

        const result = await vscode.window.showWarningMessage(
            message,
            { modal: true, detail: this.getElevationDetail(status) },
            action,
            'Cancel'
        );

        if (result === action) {
            // Show instructions based on platform
            await this.showElevationInstructions(status);
            return false; // User needs to restart with elevation
        }

        return false;
    }

    /**
     * Get command prefix for elevated execution
     */
    public getElevationPrefix(): string {
        const status = this.getStatus();
        
        if (status.isElevated) {
            return '';
        }

        switch (status.platform) {
            case 'linux':
            case 'darwin':
                return status.method === 'pkexec' ? 'pkexec ' : 'sudo ';
            case 'win32':
                return ''; // Windows requires restarting VS Code
            default:
                return '';
        }
    }

    private checkWindowsElevation(): ElevationStatus {
        try {
            // Try to access a protected location
            execSync('net session', { stdio: 'ignore' });
            return {
                isElevated: true,
                canElevate: true,
                platform: 'win32',
                method: 'uac'
            };
        } catch {
            return {
                isElevated: false,
                canElevate: true,
                platform: 'win32',
                method: 'uac'
            };
        }
    }

    private checkUnixElevation(): ElevationStatus {
        const platform = process.platform as 'linux' | 'darwin';
        
        // Check if running as root
        const uid = process.getuid?.() ?? -1;
        if (uid === 0) {
            return {
                isElevated: true,
                canElevate: true,
                platform,
                method: 'sudo'
            };
        }

        // Check if we can use sudo without password
        let canSudo = false;
        let canPkexec = false;

        try {
            execSync('sudo -n true 2>/dev/null', { stdio: 'ignore' });
            canSudo = true;
        } catch {
            canSudo = false;
        }

        // Check for pkexec (graphical sudo)
        try {
            execSync('which pkexec', { stdio: 'ignore' });
            canPkexec = true;
        } catch {
            canPkexec = false;
        }

        return {
            isElevated: false,
            canElevate: canSudo || canPkexec,
            platform,
            method: canSudo ? 'sudo' : (canPkexec ? 'pkexec' : undefined)
        };
    }

    private getElevationMessage(status: ElevationStatus, operation: string): string {
        if (status.platform === 'win32') {
            return `"${operation}" requires Administrator privileges.`;
        } else {
            return `"${operation}" requires root/sudo privileges.`;
        }
    }

    private getElevationDetail(status: ElevationStatus): string {
        if (status.platform === 'win32') {
            return `To perform this operation, VS Code needs to be running as Administrator.
            
This is required because USB write operations need direct hardware access.`;
        } else {
            return `This operation requires elevated privileges to access USB devices directly.

The command will be prefixed with '${status.method || 'sudo'}' and you may be prompted for your password.`;
        }
    }

    private getElevationAction(status: ElevationStatus): string {
        if (status.platform === 'win32') {
            return 'Show Instructions';
        } else {
            return 'Continue with sudo';
        }
    }

    private async showElevationInstructions(status: ElevationStatus): Promise<void> {
        // Check if we're in a remote workspace
        const remoteInfo = RemoteDetector.detect();
        
        if (remoteInfo.isRemote && remoteInfo.type === 'ssh') {
            const message = `You are connected via SSH (${RemoteDetector.getDescription(remoteInfo)}).

The operation will run with 'sudo' in the integrated terminal.
You will be prompted for your password on the remote host.

Note: USB devices on remote hosts are typically not accessible unless using USB passthrough.`;

            await vscode.window.showInformationMessage(message, { modal: true }, 'OK');
            return;
        }

        if (status.platform === 'win32') {
            const message = `To run as Administrator:

1. Close VS Code
2. Right-click on VS Code icon
3. Select "Run as administrator"
4. Re-open this workspace
5. Try the operation again

Alternatively, you can run the operation from an Administrator PowerShell/Terminal.`;

            await vscode.window.showInformationMessage(message, { modal: true }, 'OK');
        } else {
            // Linux/macOS - we'll use sudo in terminal
            const message = `The operation will run with '${status.method}' in the integrated terminal.

You may be prompted for your password.`;

            await vscode.window.showInformationMessage(message, { modal: true }, 'OK');
        }
    }
}
