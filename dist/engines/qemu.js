"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QemuEngine = void 0;
const vscode = require("vscode");
const system_1 = require("../utils/system");
class QemuEngine {
    constructor() { }
    async isAvailable() {
        try {
            await (0, system_1.execAsync)('qemu-system-x86_64 --version');
            return true;
        }
        catch (e) {
            return false;
        }
    }
    getCommand(deviceId) {
        // -m 2G: 2GB RAM
        // -accel kvm/whpx: Hardware acceleration if available
        // -hda: The disk
        const commonArgs = '-m 2G -bios "default"'; // UEFI might need -bios or OVMF setup, keeping simple legacy/default for now
        if (process.platform === 'win32') {
            // Windows: qemu-system-x86_64 -hda \\.\PHYSICALDRIVE1 -accel whpx,value=off (whpx might be tricky, use tcg/haxm if installed, or default)
            // Ideally check for accel support. For safety, no accel default to ensure it runs, albeit slow.
            // deviceId is \\.\PHYSICALDRIVE1
            return `qemu-system-x86_64 -hda "${deviceId}" -m 2G`;
        }
        else {
            // Linux: sudo qemu-system-x86_64 -hda /dev/sdb -enable-kvm
            // We assume KVM is available on Linux for better perf.
            return `sudo qemu-system-x86_64 -hda "${deviceId}" -m 2G -enable-kvm`;
        }
    }
    async launch(deviceId) {
        if (!await this.isAvailable()) {
            throw new Error('QEMU is not found in PATH. Please install QEMU first.');
        }
        const command = this.getCommand(deviceId);
        const terminal = vscode.window.createTerminal('USB Test Drive (QEMU)');
        terminal.show();
        terminal.sendText('echo "Starting QEMU Test Drive..."');
        terminal.sendText(command);
    }
}
exports.QemuEngine = QemuEngine;
//# sourceMappingURL=qemu.js.map