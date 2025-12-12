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
exports.QemuEngine = void 0;
const vscode = __importStar(require("vscode"));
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