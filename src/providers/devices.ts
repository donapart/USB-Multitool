import * as vscode from 'vscode';
import { WindowsDiscovery } from '../discovery/windows';
import { LinuxDiscovery } from '../discovery/linux';
import { DiskInfo } from '../utils/system';

export interface DiskQuickPickItem extends vscode.QuickPickItem {
    disk: DiskInfo;
}

export class DeviceProvider implements vscode.TreeDataProvider<DeviceItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<DeviceItem | undefined | null | void> = new vscode.EventEmitter<DeviceItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<DeviceItem | undefined | null | void> = this._onDidChangeTreeData.event;
    private winDiscovery = new WindowsDiscovery();
    private linuxDiscovery = new LinuxDiscovery();
    private cachedDisks: DiskInfo[] = [];

    getTreeItem(element: DeviceItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: DeviceItem): Promise<DeviceItem[]> {
        if (element) {
            return [];
        } else {
            // Determine OS and scan
            if (process.platform === 'win32') {
                this.cachedDisks = await this.winDiscovery.scan();
            } else if (process.platform === 'linux') {
                this.cachedDisks = await this.linuxDiscovery.scan();
            } else if (process.platform === 'darwin') {
                const { MacOSDiscovery } = await import('../discovery/macos');
                const macDiscovery = new MacOSDiscovery();
                this.cachedDisks = await macDiscovery.scan();
            } else {
                 this.cachedDisks = []; 
            }

            if (this.cachedDisks.length === 0) {
                 return [new DeviceItem('No USB devices found', vscode.TreeItemCollapsibleState.None, 'none', 'Info')];
            }

            return this.cachedDisks.map(disk => {
                return new DeviceItem(
                    disk.name,
                    vscode.TreeItemCollapsibleState.None,
                    disk.id,
                    disk.mountpoint || 'No Mount',
                    disk.size,
                    disk
                );
            });
        }
    }

    async refresh(): Promise<void> {
        this._onDidChangeTreeData.fire();
    }

    async getDeviceQuickPicks(): Promise<DiskQuickPickItem[]> {
        await this.refresh();
        
        let disks: DiskInfo[] = [];
        if (process.platform === 'win32') {
            disks = await this.winDiscovery.scan();
        } else if (process.platform === 'linux') {
            disks = await this.linuxDiscovery.scan();
        } else if (process.platform === 'darwin') {
            const { MacOSDiscovery } = await import('../discovery/macos');
            const macDiscovery = new MacOSDiscovery();
            disks = await macDiscovery.scan();
        }
        
        return disks.map(disk => ({
            label: disk.id, 
            description: disk.name,
            detail: `Size: ${disk.size} bytes`,
            disk: disk
        }));
    }
}

export class DeviceItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly deviceId: string,
        public readonly status: string,
        public readonly size?: number,
        public readonly disk?: DiskInfo
    ) {
        super(label, collapsibleState);
        this.tooltip = `${this.label} - ${this.status} (${this.deviceId})`;
        this.description = this.status;
        this.contextValue = 'device';
        
        if (this.deviceId === 'none') {
             this.iconPath = new vscode.ThemeIcon('info');
        } else {
             this.iconPath = new vscode.ThemeIcon('device-mobile');
        }
    }
}
