/**
 * USB Multitool - Remote Workspace Detector
 * Detects if VS Code is running in a remote workspace (SSH, WSL, etc.)
 */

import * as vscode from 'vscode';

export interface RemoteInfo {
    isRemote: boolean;
    type?: 'ssh' | 'wsl' | 'container' | 'tunnels' | 'other';
    host?: string;
    user?: string;
}

export class RemoteDetector {
    /**
     * Detect if we're in a remote workspace
     */
    public static detect(): RemoteInfo {
        const remoteName = vscode.env.remoteName;
        
        if (!remoteName) {
            return { isRemote: false };
        }

        // Parse remote type
        let type: RemoteInfo['type'] = 'other';
        if (remoteName.includes('ssh')) {
            type = 'ssh';
        } else if (remoteName.includes('wsl')) {
            type = 'wsl';
        } else if (remoteName.includes('container')) {
            type = 'container';
        } else if (remoteName.includes('tunnels')) {
            type = 'tunnels';
        }

        // Try to extract host info from workspace folder
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        let host: string | undefined;
        let user: string | undefined;

        if (workspaceFolder && workspaceFolder.uri.scheme === 'vscode-remote') {
            // Format: vscode-remote://ssh-remote+user@host/path
            const match = workspaceFolder.uri.authority.match(/([^+]+)\+([^@]+)@(.+)/);
            if (match) {
                type = match[1] as RemoteInfo['type'];
                user = match[2];
                host = match[3];
            }
        }

        return {
            isRemote: true,
            type,
            host,
            user
        };
    }

    /**
     * Get user-friendly remote description
     */
    public static getDescription(info: RemoteInfo): string {
        if (!info.isRemote) {
            return 'Local workspace';
        }

        const parts: string[] = [];
        if (info.user) {
            parts.push(info.user);
        }
        if (info.host) {
            parts.push(`@${info.host}`);
        }
        if (info.type) {
            parts.push(`(${info.type.toUpperCase()})`);
        }

        return parts.join(' ') || `Remote (${info.type})`;
    }

    /**
     * Check if privilege escalation is possible in remote context
     */
    public static canElevate(info: RemoteInfo): boolean {
        if (!info.isRemote) {
            return true; // Local can always elevate
        }

        // SSH/WSL can use sudo
        if (info.type === 'ssh' || info.type === 'wsl') {
            return true;
        }

        // Containers might not have sudo
        if (info.type === 'container') {
            return false;
        }

        return false;
    }
}
