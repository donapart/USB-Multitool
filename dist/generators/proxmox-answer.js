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
exports.ProxmoxAnswerFileGenerator = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
class ProxmoxAnswerFileGenerator {
    async generate(destPath) {
        // Proxmox VE 8+ Automated Installation uses answer.toml
        const hostname = await vscode.window.showInputBox({
            prompt: 'Hostname (FQDN)',
            placeHolder: 'pve.local',
            value: 'pve.local'
        });
        if (!hostname)
            return;
        const ip = await vscode.window.showInputBox({
            prompt: 'IP Address (or "dhcp")',
            placeHolder: '192.168.1.100/24',
            value: 'dhcp'
        });
        if (!ip)
            return;
        let gateway = '';
        let dns = '';
        if (ip !== 'dhcp') {
            gateway = await vscode.window.showInputBox({
                prompt: 'Gateway',
                placeHolder: '192.168.1.1'
            }) || '';
            dns = await vscode.window.showInputBox({
                prompt: 'DNS Server',
                placeHolder: '8.8.8.8'
            }) || '8.8.8.8';
        }
        const email = await vscode.window.showInputBox({
            prompt: 'Admin Email',
            placeHolder: 'admin@example.com'
        });
        if (!email)
            return;
        const password = await vscode.window.showInputBox({
            prompt: 'Root Password',
            password: true
        });
        if (!password)
            return;
        const targetDisk = await vscode.window.showInputBox({
            prompt: 'Target Disk (e.g., /dev/sda)',
            placeHolder: '/dev/sda',
            value: '/dev/sda'
        });
        if (!targetDisk)
            return;
        const filesystem = await vscode.window.showQuickPick([
            { label: 'ext4', description: 'Standard Linux filesystem' },
            { label: 'xfs', description: 'High-performance filesystem' },
            { label: 'zfs', description: 'ZFS (RAID+Compression)' }
        ], { placeHolder: 'Select Filesystem' });
        if (!filesystem)
            return;
        // Generate TOML
        const toml = `# Proxmox VE Automated Installation Answer File
# Place this file at /answer.toml on the USB stick root

[global]
keyboard = "de"
country = "de"
fqdn = "${hostname}"
mailto = "${email}"
timezone = "Europe/Berlin"
root_password = "${password}"

[network]
source = "${ip === 'dhcp' ? 'from-dhcp' : 'from-answer'}"
${ip !== 'dhcp' ? `cidr = "${ip}"
gateway = "${gateway}"
dns = "${dns}"` : ''}

[disk-setup]
filesystem = "${filesystem.label}"
disk_list = ["${targetDisk}"]
${filesystem.label === 'zfs' ? `
zfs.raid = "raid0"
zfs.compress = "on"
zfs.checksum = "on"
zfs.copies = 1` : ''}
`;
        fs.writeFileSync(destPath, toml, 'utf8');
    }
}
exports.ProxmoxAnswerFileGenerator = ProxmoxAnswerFileGenerator;
//# sourceMappingURL=proxmox-answer.js.map