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
exports.VentoyEngine = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class VentoyEngine {
    // Ventoy installation is complex to bundle (requires binaries).
    // Strategy:
    // 1. Check if Ventoy is in PATH or known location.
    // 2. Or provide a link to download.
    // 3. For MVP, we assume user has 'ventoy-cli' or similar on Linux,
    //    and on Windows we might just open the Ventoy GUI or use a script wrapper if Ventoy2Disk.exe is present.
    // BETTER: Download Ventoy release on demand? That's heavy.
    // LIGHTWEIGHT: Support updating/managing EXISTING Ventoy sticks (Copy ISOs).
    // INSTALL: Just launch the official tool if found.
    async install(deviceId) {
        // This is tricky cross-platform without bundling 20MB of binaries.
        // Let's assume for MVP: We manage the CONTENT of Ventoy sticks.
        // But the user asked for "Ventoy Initialize".
        // Option A: Ask user to point to Ventoy executable.
        const ventoyPath = vscode.workspace.getConfiguration('usbMultitool').get('ventoyPath');
        if (!ventoyPath) {
            const selection = await vscode.window.showErrorMessage('Ventoy executable path not configured.', 'Configure', 'Download Ventoy');
            if (selection === 'Configure') {
                vscode.commands.executeCommand('workbench.action.openSettings', 'usbMultitool.ventoyPath');
            }
            else if (selection === 'Download Ventoy') {
                vscode.env.openExternal(vscode.Uri.parse('https://www.ventoy.net/en/download.html'));
            }
            return;
        }
        // Execute Ventoy2Disk
        // Windows: Ventoy2Disk.exe VTOYCLI /I /Drive:E:
        // Linux: sudo sh Ventoy2Disk.sh -i /dev/sdb
        const terminal = vscode.window.createTerminal('Ventoy Install');
        terminal.show();
        if (process.platform === 'win32') {
            // Need drive letter for Windows CLI?
            // deviceId is \\.\PHYSICALDRIVE1. Ventoy CLI on Windows might need drive letter or index.
            // Usually Ventoy2Disk.exe is GUI, but there is VTOYCLI.
            // Let's print the command for now.
            terminal.sendText(`& "${ventoyPath}" VTOYCLI /I /Drive:${deviceId} (Check syntax!)`);
        }
        else {
            terminal.sendText(`sudo sh "${ventoyPath}" -i ${deviceId}`);
        }
    }
    async copyIso(isoPath, deviceMountPoint) {
        // Check if it looks like Ventoy
        // Ventoy usually has a partition labeled 'Ventoy' (exFAT).
        const targetDir = path.join(deviceMountPoint, 'ISO'); // Convention? Or root.
        // Let's put in root for Ventoy default.
        const targetFile = path.join(deviceMountPoint, path.basename(isoPath));
        // Use copy command with progress if possible, or just node fs copyFile
        // Large file copy in Node might block event loop if not careful, but fs.promises.copyFile is okay.
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Copying ${path.basename(isoPath)} to Ventoy Stick...`,
            cancellable: true
        }, async (progress, token) => {
            // Manual chunked copy to show progress?
            // Or simple fs.copyFile
            // For 5GB file, simple copyFile gives no progress.
            // Implementation of chunked copy with progress
            const fs = require('fs');
            const stat = fs.statSync(isoPath);
            const size = stat.size;
            let copied = 0;
            const readStream = fs.createReadStream(isoPath);
            const writeStream = fs.createWriteStream(targetFile);
            return new Promise((resolve, reject) => {
                readStream.on('data', (chunk) => {
                    if (token.isCancellationRequested) {
                        readStream.destroy();
                        writeStream.destroy();
                        reject('Cancelled');
                        return;
                    }
                    copied += chunk.length;
                    const percentage = (copied / size) * 100;
                    progress.report({ message: `${percentage.toFixed(1)}%`, increment: 0 }); // increment 0 because we define absolute msg
                });
                writeStream.on('finish', resolve);
                writeStream.on('error', reject);
                readStream.on('error', reject);
                readStream.pipe(writeStream);
            });
        });
    }
}
exports.VentoyEngine = VentoyEngine;
//# sourceMappingURL=ventoy.js.map