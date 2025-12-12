"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceItem = exports.DeviceProvider = void 0;
const vscode = require("vscode");
const windows_1 = require("../discovery/windows");
const linux_1 = require("../discovery/linux");
class DeviceProvider {
    constructor() {
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        this.winDiscovery = new windows_1.WindowsDiscovery();
        this.linuxDiscovery = new linux_1.LinuxDiscovery();
        this.cachedDisks = [];
    }
    getTreeItem(element) {
        return element;
    }
    async getChildren(element) {
        if (element) {
            return [];
        }
        else {
            // Determine OS and scan
            if (process.platform === 'win32') {
                this.cachedDisks = await this.winDiscovery.scan();
            }
            else if (process.platform === 'linux') {
                this.cachedDisks = await this.linuxDiscovery.scan();
            }
            else {
                this.cachedDisks = [];
            }
            if (this.cachedDisks.length === 0) {
                return [new DeviceItem('No USB devices found', vscode.TreeItemCollapsibleState.None, 'none', 'Info')];
            }
            return this.cachedDisks.map(disk => {
                return new DeviceItem(disk.name, vscode.TreeItemCollapsibleState.None, disk.id, disk.mountpoint || 'No Mount', disk.size, disk);
            });
        }
    }
    async refresh() {
        this._onDidChangeTreeData.fire();
    }
    async getDeviceQuickPicks() {
        await this.refresh();
        let disks = [];
        if (process.platform === 'win32') {
            disks = await this.winDiscovery.scan();
        }
        else if (process.platform === 'linux') {
            disks = await this.linuxDiscovery.scan();
        }
        return disks.map(disk => ({
            label: disk.id,
            description: disk.name,
            detail: `Size: ${disk.size} bytes`,
            disk: disk
        }));
    }
}
exports.DeviceProvider = DeviceProvider;
class DeviceItem extends vscode.TreeItem {
    constructor(label, collapsibleState, deviceId, status, size, disk) {
        super(label, collapsibleState);
        this.label = label;
        this.collapsibleState = collapsibleState;
        this.deviceId = deviceId;
        this.status = status;
        this.size = size;
        this.disk = disk;
        this.tooltip = `${this.label} - ${this.status} (${this.deviceId})`;
        this.description = this.status;
        this.contextValue = 'device';
        if (this.deviceId === 'none') {
            this.iconPath = new vscode.ThemeIcon('info');
        }
        else {
            this.iconPath = new vscode.ThemeIcon('device-mobile');
        }
    }
}
exports.DeviceItem = DeviceItem;
//# sourceMappingURL=devices.js.map