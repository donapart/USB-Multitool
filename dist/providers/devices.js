"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceItem = exports.DeviceProvider = void 0;
const vscode = __importStar(require("vscode"));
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
            else if (process.platform === 'darwin') {
                const { MacOSDiscovery } = await Promise.resolve().then(() => __importStar(require('../discovery/macos')));
                const macDiscovery = new MacOSDiscovery();
                this.cachedDisks = await macDiscovery.scan();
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
        else if (process.platform === 'darwin') {
            const { MacOSDiscovery } = await Promise.resolve().then(() => __importStar(require('../discovery/macos')));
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